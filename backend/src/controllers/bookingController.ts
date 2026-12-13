import type { Request, Response } from 'express';
import { z } from 'zod';
import type { BookingService } from '../services/bookingService.js';
import { asyncHandler, parsePositiveId, parseWithSchema } from '../utils/http.js';

const bookTicketsSchema = z.object({
  tickets: z
    .number({ invalid_type_error: 'tickets must be a whole number' })
    .int('tickets must be a whole number')
    .min(1, 'tickets must be at least 1')
});

/**
 * HTTP controller for ticket booking, user booking listing, and cancellation endpoints.
 */
export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const eventId = parsePositiveId(req.params.id, 'event');
    const { tickets } = parseWithSchema(bookTicketsSchema, req.body, 'Invalid booking payload');
    const booking = this.bookingService.bookTickets(req.user!.userId, eventId, tickets);
    res.status(201).json({ booking });
  });

  getMyBookings = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const bookings = this.bookingService.getUserBookings(req.user!.userId);
    res.status(200).json({ bookings });
  });

  cancel = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const bookingId = parsePositiveId(req.params.id, 'booking');
    const booking = this.bookingService.cancelBooking(req.user!.userId, bookingId);
    res.status(200).json({ booking });
  });
}
