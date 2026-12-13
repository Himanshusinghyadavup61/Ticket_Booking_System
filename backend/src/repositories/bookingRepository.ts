import type { SqliteDatabase } from '../db/connection.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '../domain/errors.js';
import type { Booking, BookingStatus, BookingWithEvent } from '../domain/types.js';

export interface BookTicketsParams {
  userId: number;
  eventId: number;
  tickets: number;
  nowIso: string;
}

export interface CancelBookingParams {
  bookingId: number;
  userId: number;
  nowIso: string;
}

export interface IBookingRepository {
  findById(id: number): Booking | null;
  findByUserIdWithEvent(userId: number): BookingWithEvent[];
  bookTicketsAtomically(params: BookTicketsParams): Booking;
  cancelBookingAtomically(params: CancelBookingParams): Booking;
}

interface BookingRow {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  total_price: number;
  booked_at: string;
  status: BookingStatus;
}

interface BookingWithEventRow extends BookingRow {
  event_code: string;
  event_name: string;
  venue: string;
  category: string;
  event_date_time: string;
  ticket_price: number;
}

interface EventForBookingRow {
  id: number;
  date_time: string;
  ticket_price: number;
  seats_available: number;
}

interface BookingWithEventStartRow extends BookingRow {
  event_date_time: string;
}

function calculateTotalPrice(ticketPrice: number, tickets: number): number {
  return Math.round(ticketPrice * tickets * 100) / 100;
}

function mapRowToBooking(row: BookingRow): Booking {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: row.tickets,
    totalPrice: row.total_price,
    bookedAt: row.booked_at,
    status: row.status
  };
}

function mapRowToBookingWithEvent(row: BookingWithEventRow): BookingWithEvent {
  return {
    ...mapRowToBooking(row),
    eventCode: row.event_code,
    eventName: row.event_name,
    venue: row.venue,
    category: row.category,
    eventDateTime: row.event_date_time,
    ticketPrice: row.ticket_price
  };
}

/**
 * SQLite-backed implementation of IBookingRepository using ACID transactions
 * for ticket booking and cancellation seat updates.
 */
export class SqliteBookingRepository implements IBookingRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findById(id: number): Booking | null {
    const row = this.db
      .prepare(
        `SELECT id, user_id, event_id, tickets, total_price, booked_at, status
         FROM bookings
         WHERE id = ?`
      )
      .get(id) as BookingRow | undefined;

    return row ? mapRowToBooking(row) : null;
  }

  findByUserIdWithEvent(userId: number): BookingWithEvent[] {
    const rows = this.db
      .prepare(
        `SELECT
           b.id, b.user_id, b.event_id, b.tickets, b.total_price, b.booked_at, b.status,
           e.event_code, e.name AS event_name, e.venue, e.category,
           e.date_time AS event_date_time, e.ticket_price
         FROM bookings b
         INNER JOIN events e ON e.id = b.event_id
         WHERE b.user_id = ?
         ORDER BY b.booked_at DESC, b.id DESC`
      )
      .all(userId) as BookingWithEventRow[];

    return rows.map(mapRowToBookingWithEvent);
  }

  bookTicketsAtomically(params: BookTicketsParams): Booking {
    const execute = this.db.transaction((p: BookTicketsParams): Booking => {
      const event = this.db
        .prepare(
          `SELECT id, date_time, ticket_price, seats_available
           FROM events
           WHERE id = ?`
        )
        .get(p.eventId) as EventForBookingRow | undefined;

      if (!event) {
        throw new NotFoundError(`Event ${p.eventId} not found`);
      }

      if (event.date_time <= p.nowIso) {
        throw new ValidationError('Past events cannot be booked');
      }

      if (p.tickets > event.seats_available) {
        throw new ValidationError(
          `Requested ${p.tickets} tickets, but only ${event.seats_available} seats are available`
        );
      }

      const updateResult = this.db
        .prepare(
          `UPDATE events
           SET seats_available = seats_available - ?,
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ? AND seats_available >= ?`
        )
        .run(p.tickets, p.eventId, p.tickets);

      if (updateResult.changes === 0) {
        throw new ValidationError('Not enough seats available');
      }

      const totalPrice = calculateTotalPrice(event.ticket_price, p.tickets);
      const insertResult = this.db
        .prepare(
          `INSERT INTO bookings (user_id, event_id, tickets, total_price, booked_at, status)
           VALUES (?, ?, ?, ?, ?, 'confirmed')`
        )
        .run(p.userId, p.eventId, p.tickets, totalPrice, p.nowIso);

      const created = this.findById(Number(insertResult.lastInsertRowid));
      if (!created) {
        throw new Error('Failed to load newly created booking');
      }
      return created;
    });

    return execute(params);
  }

  cancelBookingAtomically(params: CancelBookingParams): Booking {
    const execute = this.db.transaction((p: CancelBookingParams): Booking => {
      const row = this.db
        .prepare(
          `SELECT
             b.id, b.user_id, b.event_id, b.tickets, b.total_price, b.booked_at, b.status,
             e.date_time AS event_date_time
           FROM bookings b
           INNER JOIN events e ON e.id = b.event_id
           WHERE b.id = ?`
        )
        .get(p.bookingId) as BookingWithEventStartRow | undefined;

      if (!row) {
        throw new NotFoundError(`Booking ${p.bookingId} not found`);
      }

      if (row.user_id !== p.userId) {
        throw new ForbiddenError('You can only cancel your own bookings');
      }

      if (row.status === 'cancelled') {
        throw new ConflictError('Booking is already cancelled');
      }

      if (row.event_date_time <= p.nowIso) {
        throw new ValidationError('Cannot cancel a booking after the event has started');
      }

      const cancelResult = this.db
        .prepare(`UPDATE bookings SET status = 'cancelled' WHERE id = ? AND status = 'confirmed'`)
        .run(p.bookingId);

      if (cancelResult.changes === 0) {
        throw new ConflictError('Booking is already cancelled');
      }

      this.db
        .prepare(
          `UPDATE events
           SET seats_available = seats_available + ?,
               updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
           WHERE id = ?`
        )
        .run(row.tickets, row.event_id);

      const updated = this.findById(p.bookingId);
      if (!updated) {
        throw new Error('Failed to load cancelled booking');
      }
      return updated;
    });

    return execute(params);
  }
}
