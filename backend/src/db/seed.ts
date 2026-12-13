import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { loadConfig } from '../config/env.js';
import { SqliteEventRepository } from '../repositories/eventRepository.js';
import { SqliteUserRepository } from '../repositories/userRepository.js';
import { createDatabase, type SqliteDatabase } from './connection.js';

export interface SeedResult {
  usersCreated: number;
  eventsCreated: number;
}

function futureIso(daysFromNow: number, hourUtc = 19): string {
  const date = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date.toISOString();
}

function pastIso(daysAgo: number, hourUtc = 19): string {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  date.setUTCHours(hourUtc, 0, 0, 0);
  return date.toISOString();
}

/**
 * Idempotently seeds demo users (admin + standard user) and sample upcoming/past events.
 */
export async function seedDatabase(db: SqliteDatabase): Promise<SeedResult> {
  const userRepo = new SqliteUserRepository(db);
  const eventRepo = new SqliteEventRepository(db);

  let usersCreated = 0;
  let eventsCreated = 0;

  const seedUsers = [
    {
      name: 'StagePass Admin',
      email: 'admin@stagepass.dev',
      password: 'Admin123!',
      role: 'admin' as const
    },
    {
      name: 'Alex Rivera',
      email: 'user@stagepass.dev',
      password: 'User123!',
      role: 'user' as const
    }
  ];

  for (const candidate of seedUsers) {
    if (!userRepo.findByEmail(candidate.email)) {
      const passwordHash = await bcrypt.hash(candidate.password, 10);
      userRepo.create({
        name: candidate.name,
        email: candidate.email,
        passwordHash,
        role: candidate.role
      });
      usersCreated += 1;
    }
  }

  const seedEvents = [
    {
      eventCode: 'CON-2027-01',
      name: 'Neon Skyline Symphony',
      venue: 'Harbor Amphitheatre',
      category: 'concert',
      dateTime: futureIso(7, 20),
      ticketPrice: 79.5,
      seatsAvailable: 140
    },
    {
      eventCode: 'CONF-2027-02',
      name: 'Full-Stack Architecture Summit',
      venue: 'Metro Convention Center',
      category: 'conference',
      dateTime: futureIso(14, 9),
      ticketPrice: 185,
      seatsAvailable: 260
    },
    {
      eventCode: 'SPT-2027-03',
      name: 'Metropolitan Derby Finals',
      venue: 'National Arena',
      category: 'sports',
      dateTime: futureIso(21, 18),
      ticketPrice: 110,
      seatsAvailable: 85
    },
    {
      eventCode: 'THT-2027-04',
      name: 'The Clockwork Overture',
      venue: 'Grand Lyric Theatre',
      category: 'theatre',
      dateTime: futureIso(30, 19),
      ticketPrice: 64,
      seatsAvailable: 0
    },
    {
      eventCode: 'CON-2026-00',
      name: 'Winter Acoustic Showcase (Past)',
      venue: 'Riverside Hall',
      category: 'concert',
      dateTime: pastIso(5, 19),
      ticketPrice: 45,
      seatsAvailable: 25
    }
  ];

  for (const eventData of seedEvents) {
    if (!eventRepo.findByEventCode(eventData.eventCode)) {
      eventRepo.create(eventData);
      eventsCreated += 1;
    }
  }

  return { usersCreated, eventsCreated };
}

async function runCli(): Promise<void> {
  const config = loadConfig();
  const db = createDatabase(config.databasePath);
  try {
    const result = await seedDatabase(db);
    console.log(
      `Seed complete: ${result.usersCreated} users created, ${result.eventsCreated} events created.`
    );
  } finally {
    db.close();
  }
}

const isDirectRun =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isDirectRun) {
  runCli().catch((err) => {
    console.error('Failed to seed database:', err);
    process.exit(1);
  });
}
