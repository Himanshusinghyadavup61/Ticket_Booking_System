import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type SqliteDatabase } from '../src/db/connection.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError
} from '../src/domain/errors.js';
import { SqliteBookingRepository } from '../src/repositories/bookingRepository.js';
import { SqliteEventRepository } from '../src/repositories/eventRepository.js';
import { SqliteUserRepository } from '../src/repositories/userRepository.js';
import { BookingService } from '../src/services/bookingService.js';

function futureIso(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
}

function pastIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe('BookingService (Unit & Repository)', () => {
  let tempDir: string;
  let db: SqliteDatabase;
  let userRepo: SqliteUserRepository;
  let eventRepo: SqliteEventRepository;
  let bookingRepo: SqliteBookingRepository;
  let bookingService: BookingService;
  let user1Id: number;
  let user2Id: number;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-bookings-unit-'));
    db = createDatabase(path.join(tempDir, 'test.db'));
    userRepo = new SqliteUserRepository(db);
    eventRepo = new SqliteEventRepository(db);
    bookingRepo = new SqliteBookingRepository(db);
    bookingService = new BookingService(bookingRepo, eventRepo);

    user1Id = userRepo.create({
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'hash1',
      role: 'user'
    }).id;

    user2Id = userRepo.create({
      name: 'Bob',
      email: 'bob@example.com',
      passwordHash: 'hash2',
      role: 'user'
    }).id;
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('books tickets, stores totalPrice at booking time, and decrements seatsAvailable', () => {
    const event = eventRepo.create({
      eventCode: 'BK-01',
      name: 'Acoustic Evening',
      venue: 'Blue Hall',
      category: 'concert',
      dateTime: futureIso(5),
      ticketPrice: 49.99,
      seatsAvailable: 10
    });

    const booking = bookingService.bookTickets(user1Id, event.id, 3);

    expect(booking.id).toBeGreaterThan(0);
    expect(booking.userId).toBe(user1Id);
    expect(booking.eventId).toBe(event.id);
    expect(booking.tickets).toBe(3);
    expect(booking.totalPrice).toBe(149.97);
    expect(booking.status).toBe('confirmed');
    expect(new Date(booking.bookedAt).toString()).not.toBe('Invalid Date');

    const updatedEvent = eventRepo.findById(event.id)!;
    expect(updatedEvent.seatsAvailable).toBe(7);

    // Changing ticket price later does not mutate historical booking totalPrice
    eventRepo.update(event.id, { ticketPrice: 99.99 });
    const myBookings = bookingService.getUserBookings(user1Id);
    expect(myBookings).toHaveLength(1);
    expect(myBookings[0]!.totalPrice).toBe(149.97);
  });

  it('rejects invalid ticket counts and leaves seatsAvailable unchanged', () => {
    const event = eventRepo.create({
      eventCode: 'BK-02',
      name: 'Tech Talk',
      venue: 'Auditorium',
      category: 'conference',
      dateTime: futureIso(5),
      ticketPrice: 25,
      seatsAvailable: 4
    });

    expect(() => bookingService.bookTickets(user1Id, event.id, 0)).toThrow(ValidationError);
    expect(() => bookingService.bookTickets(user1Id, event.id, -2)).toThrow(ValidationError);
    expect(() => bookingService.bookTickets(user1Id, event.id, 1.5)).toThrow(ValidationError);
    expect(() => bookingService.bookTickets(user1Id, event.id, 5)).toThrow(ValidationError);

    expect(eventRepo.findById(event.id)!.seatsAvailable).toBe(4);
    expect(bookingService.getUserBookings(user1Id)).toEqual([]);
  });

  it('rejects booking a past event with ValidationError and missing event with NotFoundError', () => {
    const pastEvent = eventRepo.create({
      eventCode: 'BK-PAST',
      name: 'Old Show',
      venue: 'Old Venue',
      category: 'theatre',
      dateTime: pastIso(1),
      ticketPrice: 30,
      seatsAvailable: 20
    });

    expect(() => bookingService.bookTickets(user1Id, pastEvent.id, 1)).toThrow(ValidationError);
    expect(eventRepo.findById(pastEvent.id)!.seatsAvailable).toBe(20);

    expect(() => bookingService.bookTickets(user1Id, 99999, 1)).toThrow(NotFoundError);
  });

  it('returns only the logged-in user bookings with event details', () => {
    const event = eventRepo.create({
      eventCode: 'BK-ME',
      name: 'Championship Game',
      venue: 'City Stadium',
      category: 'sports',
      dateTime: futureIso(8),
      ticketPrice: 60,
      seatsAvailable: 50
    });

    bookingService.bookTickets(user1Id, event.id, 2);
    bookingService.bookTickets(user2Id, event.id, 4);

    const user1Bookings = bookingService.getUserBookings(user1Id);
    expect(user1Bookings).toHaveLength(1);
    expect(user1Bookings[0]).toMatchObject({
      userId: user1Id,
      eventId: event.id,
      tickets: 2,
      totalPrice: 120,
      status: 'confirmed',
      eventCode: 'BK-ME',
      eventName: 'Championship Game',
      venue: 'City Stadium'
    });
  });

  it('cancels a booking, restores seats, and blocks duplicate cancellation or other users', () => {
    const event = eventRepo.create({
      eventCode: 'BK-CAN',
      name: 'Opera Night',
      venue: 'Grand Opera House',
      category: 'theatre',
      dateTime: futureIso(10),
      ticketPrice: 100,
      seatsAvailable: 10
    });

    const booking = bookingService.bookTickets(user1Id, event.id, 3);
    expect(eventRepo.findById(event.id)!.seatsAvailable).toBe(7);

    // Another user cannot cancel
    expect(() => bookingService.cancelBooking(user2Id, booking.id)).toThrow(ForbiddenError);
    expect(eventRepo.findById(event.id)!.seatsAvailable).toBe(7);

    // Owner cancels
    const cancelled = bookingService.cancelBooking(user1Id, booking.id);
    expect(cancelled.status).toBe('cancelled');
    expect(eventRepo.findById(event.id)!.seatsAvailable).toBe(10);

    // Cannot cancel twice
    expect(() => bookingService.cancelBooking(user1Id, booking.id)).toThrow(ConflictError);
    expect(eventRepo.findById(event.id)!.seatsAvailable).toBe(10);

    // Non-existent booking
    expect(() => bookingService.cancelBooking(user1Id, 99999)).toThrow(NotFoundError);
  });

  it('forbids cancelling a booking after the event has already started', () => {
    const event = eventRepo.create({
      eventCode: 'BK-STARTED',
      name: 'Started Concert',
      venue: 'Arena',
      category: 'concert',
      dateTime: futureIso(2),
      ticketPrice: 50,
      seatsAvailable: 15
    });

    const booking = bookingService.bookTickets(user1Id, event.id, 2);

    // Simulate event start time having passed
    eventRepo.update(event.id, { dateTime: pastIso(1) });

    expect(() => bookingService.cancelBooking(user1Id, booking.id)).toThrow(ValidationError);
    expect(eventRepo.findById(event.id)!.seatsAvailable).toBe(13);
  });
});
