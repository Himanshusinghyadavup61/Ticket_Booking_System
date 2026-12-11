import type { Request, Response } from 'express';
import { z } from 'zod';
import type { EventService } from '../services/eventService.js';
import { asyncHandler, parseWithSchema } from '../utils/http.js';

const idParamSchema = z.coerce.number().int().positive('Event ID must be a positive integer');

const isoDateTimeSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(new Date(val).getTime()), 'Must be a valid date-time');

const createEventSchema = z.object({
  eventCode: z.string().trim().min(1, 'eventCode is required'),
  name: z.string().trim().min(1, 'name is required'),
  venue: z.string().trim().min(1, 'venue is required'),
  category: z.string().trim().min(1, 'category is required'),
  dateTime: isoDateTimeSchema,
  ticketPrice: z.number().min(0, 'ticketPrice must be non-negative'),
  seatsAvailable: z.number().int('seatsAvailable must be a whole number').min(0)
});

const updateEventSchema = createEventSchema.partial();

const addSeatsSchema = z.object({
  seats: z.number().int('seats must be a whole number').min(1, 'seats must be at least 1')
});

const optionalNonEmptyString = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  z.string().trim().optional()
);

const optionalNonNegativeNumber = z.preprocess(
  (val) => (val === '' || val === null ? undefined : val),
  z.coerce.number().min(0).optional()
);

const searchQuerySchema = z.object({
  name: optionalNonEmptyString,
  venue: optionalNonEmptyString,
  category: optionalNonEmptyString,
  startDate: optionalNonEmptyString,
  endDate: optionalNonEmptyString,
  minPrice: optionalNonNegativeNumber,
  maxPrice: optionalNonNegativeNumber
});

/**
 * HTTP controller for Event listing, search, and admin management endpoints.
 */
export class EventController {
  constructor(private readonly eventService: EventService) {}

  create = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const input = parseWithSchema(createEventSchema, req.body, 'Invalid event payload');
    const event = this.eventService.createEvent(input);
    res.status(201).json({ event });
  });

  listUpcoming = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    const events = this.eventService.listUpcomingEvents();
    res.status(200).json({ events });
  });

  search = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const filters = parseWithSchema(searchQuerySchema, req.query, 'Invalid search parameters');
    const events = this.eventService.searchEvents(filters);
    res.status(200).json({ events });
  });

  update = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = parseWithSchema(idParamSchema, req.params.id, 'Invalid event ID');
    const input = parseWithSchema(updateEventSchema, req.body, 'Invalid event update payload');
    const event = this.eventService.updateEvent(id, input);
    res.status(200).json({ event });
  });

  remove = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = parseWithSchema(idParamSchema, req.params.id, 'Invalid event ID');
    this.eventService.deleteEvent(id);
    res.status(200).json({ message: 'Event deleted successfully' });
  });

  addSeats = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const id = parseWithSchema(idParamSchema, req.params.id, 'Invalid event ID');
    const { seats } = parseWithSchema(addSeatsSchema, req.body, 'Invalid add-seats payload');
    const event = this.eventService.addSeats(id, seats);
    res.status(200).json({ event });
  });
}
