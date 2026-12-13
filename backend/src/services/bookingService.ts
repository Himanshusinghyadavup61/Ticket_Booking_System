import { ValidationError } from '../domain/errors.js';
import type { Booking, BookingWithEvent } from '../domain/types.js';
import type { IBookingRepository } from '../repositories/bookingRepository.js';

/**
 * Coordinates ticket booking, user booking history retrieval, and booking cancellation rules.
 */
export class BookingService {
  constructor(private readonly bookingRepository: IBookingRepository) {}

  bookTickets(userId: number, eventId: number, tickets: number): Booking {
    if (!Number.isInteger(tickets) || tickets < 1) {
      throw new ValidationError('tickets must be a whole number of at least 1');
    }

    return this.bookingRepository.bookTicketsAtomically({
      userId,
      eventId,
      tickets,
      nowIso: new Date().toISOString()
    });
  }

  getUserBookings(userId: number): BookingWithEvent[] {
    return this.bookingRepository.findByUserIdWithEvent(userId);
  }

  cancelBooking(userId: number, bookingId: number): Booking {
    return this.bookingRepository.cancelBookingAtomically({
      bookingId,
      userId,
      nowIso: new Date().toISOString()
    });
  }
}
