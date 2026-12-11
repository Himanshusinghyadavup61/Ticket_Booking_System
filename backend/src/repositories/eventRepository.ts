import type { SqliteDatabase } from '../db/connection.js';
import type { Event, EventSearchFilters } from '../domain/types.js';

export interface CreateEventData {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface UpdateEventData {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  dateTime?: string;
  ticketPrice?: number;
  seatsAvailable?: number;
}

export interface IEventRepository {
  create(data: CreateEventData): Event;
  findById(id: number): Event | null;
  findByEventCode(eventCode: string): Event | null;
  findUpcoming(nowIso: string): Event[];
  search(filters: EventSearchFilters): Event[];
  update(id: number, data: UpdateEventData): Event | null;
  delete(id: number): boolean;
  addSeats(id: number, seats: number): Event | null;
}

interface EventRow {
  id: number;
  event_code: string;
  name: string;
  venue: string;
  category: string;
  date_time: string;
  ticket_price: number;
  seats_available: number;
  created_at: string;
  updated_at: string;
}

function mapRowToEvent(row: EventRow): Event {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: row.date_time,
    ticketPrice: row.ticket_price,
    seatsAvailable: row.seats_available,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

const EVENT_COLUMNS = `
  id, event_code, name, venue, category, date_time,
  ticket_price, seats_available, created_at, updated_at
`;

/**
 * SQLite-backed implementation of IEventRepository.
 */
export class SqliteEventRepository implements IEventRepository {
  constructor(private readonly db: SqliteDatabase) {}

  create(data: CreateEventData): Event {
    const result = this.db
      .prepare(
        `INSERT INTO events (
          event_code, name, venue, category, date_time, ticket_price, seats_available
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.eventCode,
        data.name,
        data.venue,
        data.category,
        data.dateTime,
        data.ticketPrice,
        data.seatsAvailable
      );

    const created = this.findById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error('Failed to load newly created event');
    }
    return created;
  }

  findById(id: number): Event | null {
    const row = this.db
      .prepare(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = ?`)
      .get(id) as EventRow | undefined;

    return row ? mapRowToEvent(row) : null;
  }

  findByEventCode(eventCode: string): Event | null {
    const row = this.db
      .prepare(`SELECT ${EVENT_COLUMNS} FROM events WHERE event_code = ? COLLATE NOCASE`)
      .get(eventCode) as EventRow | undefined;

    return row ? mapRowToEvent(row) : null;
  }

  findUpcoming(nowIso: string): Event[] {
    const rows = this.db
      .prepare(
        `SELECT ${EVENT_COLUMNS}
         FROM events
         WHERE date_time > ?
         ORDER BY date_time ASC`
      )
      .all(nowIso) as EventRow[];

    return rows.map(mapRowToEvent);
  }

  search(filters: EventSearchFilters): Event[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.name !== undefined && filters.name.trim() !== '') {
      conditions.push('LOWER(name) LIKE ?');
      params.push(`%${filters.name.trim().toLowerCase()}%`);
    }

    if (filters.venue !== undefined && filters.venue.trim() !== '') {
      conditions.push('LOWER(venue) LIKE ?');
      params.push(`%${filters.venue.trim().toLowerCase()}%`);
    }

    if (filters.category !== undefined && filters.category.trim() !== '') {
      conditions.push('LOWER(category) = ?');
      params.push(filters.category.trim().toLowerCase());
    }

    if (filters.startDate !== undefined) {
      conditions.push('date_time >= ?');
      params.push(filters.startDate);
    }

    if (filters.endDate !== undefined) {
      conditions.push('date_time <= ?');
      params.push(filters.endDate);
    }

    if (filters.minPrice !== undefined) {
      conditions.push('ticket_price >= ?');
      params.push(filters.minPrice);
    }

    if (filters.maxPrice !== undefined) {
      conditions.push('ticket_price <= ?');
      params.push(filters.maxPrice);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT ${EVENT_COLUMNS} FROM events ${whereClause} ORDER BY date_time ASC`)
      .all(...params) as EventRow[];

    return rows.map(mapRowToEvent);
  }

  update(id: number, data: UpdateEventData): Event | null {
    const assignments: string[] = [];
    const params: Array<string | number> = [];

    if (data.eventCode !== undefined) {
      assignments.push('event_code = ?');
      params.push(data.eventCode);
    }
    if (data.name !== undefined) {
      assignments.push('name = ?');
      params.push(data.name);
    }
    if (data.venue !== undefined) {
      assignments.push('venue = ?');
      params.push(data.venue);
    }
    if (data.category !== undefined) {
      assignments.push('category = ?');
      params.push(data.category);
    }
    if (data.dateTime !== undefined) {
      assignments.push('date_time = ?');
      params.push(data.dateTime);
    }
    if (data.ticketPrice !== undefined) {
      assignments.push('ticket_price = ?');
      params.push(data.ticketPrice);
    }
    if (data.seatsAvailable !== undefined) {
      assignments.push('seats_available = ?');
      params.push(data.seatsAvailable);
    }

    if (assignments.length === 0) {
      return this.findById(id);
    }

    assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
    params.push(id);

    const result = this.db
      .prepare(`UPDATE events SET ${assignments.join(', ')} WHERE id = ?`)
      .run(...params);

    if (result.changes === 0) {
      return null;
    }
    return this.findById(id);
  }

  delete(id: number): boolean {
    const result = this.db.prepare(`DELETE FROM events WHERE id = ?`).run(id);
    return result.changes > 0;
  }

  addSeats(id: number, seats: number): Event | null {
    const result = this.db
      .prepare(
        `UPDATE events
         SET seats_available = seats_available + ?,
             updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`
      )
      .run(seats, id);

    if (result.changes === 0) {
      return null;
    }
    return this.findById(id);
  }
}
