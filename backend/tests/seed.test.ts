import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createDatabase, type SqliteDatabase } from '../src/db/connection.js';
import { seedDatabase } from '../src/db/seed.js';

describe('Database Seed (Idempotency)', () => {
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

  it('seeds demo users and sample upcoming/past events idempotently', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-seed-'));
    tempDirs.push(dir);
    const db = createDatabase(path.join(dir, 'seed.db'));
    dbs.push(db);

    const first = await seedDatabase(db);
    expect(first.usersCreated).toBe(2);
    expect(first.eventsCreated).toBe(5);

    const second = await seedDatabase(db);
    expect(second.usersCreated).toBe(0);
    expect(second.eventsCreated).toBe(0);

    const users = db.prepare('SELECT email, role FROM users ORDER BY role').all() as Array<{
      email: string;
      role: string;
    }>;
    expect(users).toEqual([
      { email: 'admin@stagepass.dev', role: 'admin' },
      { email: 'user@stagepass.dev', role: 'user' }
    ]);

    const nowIso = new Date().toISOString();
    const upcomingCount = (
      db.prepare('SELECT COUNT(*) AS count FROM events WHERE date_time > ?').get(nowIso) as {
        count: number;
      }
    ).count;
    const pastCount = (
      db.prepare('SELECT COUNT(*) AS count FROM events WHERE date_time <= ?').get(nowIso) as {
        count: number;
      }
    ).count;

    expect(upcomingCount).toBe(4);
    expect(pastCount).toBe(1);
  });
});
