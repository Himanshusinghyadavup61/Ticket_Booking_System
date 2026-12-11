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

type SqlParam = string | number;

const UPDATE_COLUMN_MAP: ReadonlyArray<[keyof UpdateEventData, string]> = [
  ['eventCode', 'event_code'],
  ['name', 'name'],
  ['venue', 'venue'],
  ['category', 'category'],
  ['dateTime', 'date_time'],
  ['ticketPrice', 'ticket_price'],
  ['seatsAvailable', 'seats_available']
];

function buildSearchWhereClause(filters: EventSearchFilters): {
  whereClause: string;
  params: SqlParam[];
} {
  const conditions: string[] = [];
  const params: SqlParam[] = [];

  const addLike = (column: string, value?: string) => {
    const trimmed = value?.trim();
    if (trimmed) {
      conditions.push(`LOWER(${column}) LIKE ?`);
      params.push(`%${trimmed.toLowerCase()}%`);
    }
  };

  addLike('name', filters.name);
  addLike('venue', filters.venue);

  const category = filters.category?.trim();
  if (category) {
    conditions.push('LOWER(category) = ?');
    params.push(category.toLowerCase());
  }

  const comparisons: ReadonlyArray<[string, SqlParam | undefined]> = [
    ['date_time >= ?', filters.startDate],
    ['date_time <= ?', filters.endDate],
    ['ticket_price >= ?', filters.minPrice],
    ['ticket_price <= ?', filters.maxPrice]
  ];

  for (const [clause, value] of comparisons) {
    if (value !== undefined) {
      conditions.push(clause);
      params.push(value);
    }
  }

  return {
    whereClause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params
  };
}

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
    const { whereClause, params } = buildSearchWhereClause(filters);
    const rows = this.db
      .prepare(`SELECT ${EVENT_COLUMNS} FROM events ${whereClause} ORDER BY date_time ASC`)
      .all(...params) as EventRow[];

    return rows.map(mapRowToEvent);
  }

  update(id: number, data: UpdateEventData): Event | null {
    const assignments: string[] = [];
    const params: SqlParam[] = [];

    for (const [key, column] of UPDATE_COLUMN_MAP) {
      const value = data[key];
      if (value !== undefined) {
        assignments.push(`${column} = ?`);
        params.push(value);
      }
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
