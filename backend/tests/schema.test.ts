import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type SqliteDatabase } from '../src/db/connection.js';

describe('Database Schema Setup', () => {
  const tempDirs: string[] = [];
  const dbs: SqliteDatabase[] = [];

  afterEach(() => {
    while (dbs.length > 0) {
      dbs.pop()?.close();
    }
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('creates a file-backed SQLite database with users, events, and bookings tables', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-schema-'));
    tempDirs.push(dir);
    const dbPath = path.join(dir, 'test.db');

    const db = createDatabase(dbPath);
    dbs.push(db);

    expect(fs.existsSync(dbPath)).toBe(true);

    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users', 'events', 'bookings') ORDER BY name"
      )
      .all() as Array<{ name: string }>;

    expect(tables.map((t) => t.name)).toEqual(['bookings', 'events', 'users']);
  });
});
