import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type SqliteDatabase } from '../src/db/connection.js';
import { ConflictError, NotFoundError, ValidationError } from '../src/domain/errors.js';
import { SqliteEventRepository } from '../src/repositories/eventRepository.js';
import { EventService } from '../src/services/eventService.js';

function futureIso(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
}

function pastIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe('EventService (Unit & Repository)', () => {
  let tempDir: string;
  let db: SqliteDatabase;
  let eventRepo: SqliteEventRepository;
  let eventService: EventService;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-events-unit-'));
    db = createDatabase(path.join(tempDir, 'test.db'));
    eventRepo = new SqliteEventRepository(db);
    eventService = new EventService(eventRepo);
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates an event and rejects duplicate eventCode (case-insensitive) with ConflictError', () => {
    const created = eventService.createEvent({
      eventCode: 'CON-2027-01',
      name: 'Midnight Symphony',
      venue: 'Royal Hall',
      category: 'concert',
      dateTime: futureIso(10),
      ticketPrice: 75.5,
      seatsAvailable: 120
    });

    expect(created.id).toBeGreaterThan(0);
    expect(created.eventCode).toBe('CON-2027-01');
    expect(created.seatsAvailable).toBe(120);

    expect(() =>
      eventService.createEvent({
        eventCode: 'con-2027-01',
        name: 'Duplicate Event',
        venue: 'Other Hall',
        category: 'concert',
        dateTime: futureIso(12),
        ticketPrice: 50,
        seatsAvailable: 40
      })
    ).toThrow(ConflictError);
  });

  it('lists only upcoming events ordered chronologically', () => {
    eventService.createEvent({
      eventCode: 'PAST-01',
      name: 'Past Expo',
      venue: 'Old Center',
      category: 'conference',
      dateTime: pastIso(2),
      ticketPrice: 20,
      seatsAvailable: 50
    });
    eventService.createEvent({
      eventCode: 'FUT-02',
      name: 'Later Show',
      venue: 'Arena B',
      category: 'sports',
      dateTime: futureIso(20),
      ticketPrice: 90,
      seatsAvailable: 200
    });
    eventService.createEvent({
      eventCode: 'FUT-01',
      name: 'Sooner Show',
      venue: 'Arena A',
      category: 'concert',
      dateTime: futureIso(5),
      ticketPrice: 45,
      seatsAvailable: 100
    });

    const upcoming = eventService.listUpcomingEvents();
    expect(upcoming.map((e) => e.eventCode)).toEqual(['FUT-01', 'FUT-02']);
  });

  it('searches events by name, venue, category, date range, and price range', () => {
    const d1 = futureIso(5);
    const d2 = futureIso(15);
    const d3 = futureIso(30);

    eventService.createEvent({
      eventCode: 'SRCH-01',
      name: 'Rock Night Live',
      venue: 'Madison Arena',
      category: 'concert',
      dateTime: d1,
      ticketPrice: 50,
      seatsAvailable: 100
    });
    eventService.createEvent({
      eventCode: 'SRCH-02',
      name: 'TypeScript Summit',
      venue: 'Tech Convention Center',
      category: 'conference',
      dateTime: d2,
      ticketPrice: 150,
      seatsAvailable: 300
    });
    eventService.createEvent({
      eventCode: 'SRCH-03',
      name: 'Chamber Rock Gala',
      venue: 'Grand Theatre',
      category: 'theatre',
      dateTime: d3,
      ticketPrice: 120,
      seatsAvailable: 80
    });

    expect(eventService.searchEvents({ name: 'rock' }).map((e) => e.eventCode)).toEqual([
      'SRCH-01',
      'SRCH-03'
    ]);
    expect(eventService.searchEvents({ venue: 'convention' }).map((e) => e.eventCode)).toEqual([
      'SRCH-02'
    ]);
    expect(eventService.searchEvents({ category: 'CONCERT' }).map((e) => e.eventCode)).toEqual([
      'SRCH-01'
    ]);
    expect(
      eventService.searchEvents({ minPrice: 100, maxPrice: 140 }).map((e) => e.eventCode)
    ).toEqual(['SRCH-03']);
    expect(
      eventService.searchEvents({ startDate: futureIso(10), endDate: futureIso(20) }).map((e) => e.eventCode)
    ).toEqual(['SRCH-02']);
  });

  it('rejects invalid search price or date ranges with ValidationError', () => {
    expect(() => eventService.searchEvents({ minPrice: 200, maxPrice: 50 })).toThrow(ValidationError);
    expect(() =>
      eventService.searchEvents({ startDate: futureIso(20), endDate: futureIso(5) })
    ).toThrow(ValidationError);
  });

  it('updates an event while allowing its own eventCode and rejecting another eventCode', () => {
    const first = eventService.createEvent({
      eventCode: 'UPD-01',
      name: 'Original Name',
      venue: 'Venue A',
      category: 'concert',
      dateTime: futureIso(8),
      ticketPrice: 40,
      seatsAvailable: 60
    });
    eventService.createEvent({
      eventCode: 'UPD-02',
      name: 'Second Event',
      venue: 'Venue B',
      category: 'sports',
      dateTime: futureIso(9),
      ticketPrice: 60,
      seatsAvailable: 80
    });

    const updatedSameCode = eventService.updateEvent(first.id, {
      eventCode: 'UPD-01',
      name: 'Updated Name',
      ticketPrice: 55
    });
    expect(updatedSameCode.name).toBe('Updated Name');
    expect(updatedSameCode.ticketPrice).toBe(55);

    expect(() =>
      eventService.updateEvent(first.id, { eventCode: 'upd-02' })
    ).toThrow(ConflictError);

    expect(() =>
      eventService.updateEvent(99999, { name: 'Ghost' })
    ).toThrow(NotFoundError);
  });

  it('deletes an event and throws NotFoundError if missing', () => {
    const created = eventService.createEvent({
      eventCode: 'DEL-01',
      name: 'Deletable Event',
      venue: 'Hall C',
      category: 'theatre',
      dateTime: futureIso(6),
      ticketPrice: 35,
      seatsAvailable: 45
    });

    eventService.deleteEvent(created.id);
    expect(eventService.listUpcomingEvents()).toEqual([]);
    expect(() => eventService.deleteEvent(created.id)).toThrow(NotFoundError);
  });

  it('adds seats to an event and rejects non-positive or non-integer seat counts', () => {
    const created = eventService.createEvent({
      eventCode: 'SEAT-01',
      name: 'Seat Expansion Event',
      venue: 'Stadium',
      category: 'sports',
      dateTime: futureIso(7),
      ticketPrice: 80,
      seatsAvailable: 25
    });

    const updated = eventService.addSeats(created.id, 50);
    expect(updated.seatsAvailable).toBe(75);

    expect(() => eventService.addSeats(created.id, 0)).toThrow(ValidationError);
    expect(() => eventService.addSeats(created.id, -10)).toThrow(ValidationError);
    expect(() => eventService.addSeats(created.id, 2.5)).toThrow(ValidationError);
    expect(() => eventService.addSeats(99999, 10)).toThrow(NotFoundError);
  });
});
