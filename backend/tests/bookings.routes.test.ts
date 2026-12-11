import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import type { Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDatabase, type SqliteDatabase } from '../src/db/connection.js';

function futureIso(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
}

function pastIso(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe('Bookings API (Integration)', () => {
  const jwtSecret = 'bookings-integration-secret';
  let tempDir: string;
  let db: SqliteDatabase;
  let app: Express;
  let user1Token: string;
  let user2Token: string;
  let adminToken: string;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-bookings-api-'));
    db = createDatabase(path.join(tempDir, 'test.db'));
    app = createApp({ db, jwtSecret, jwtExpiresIn: '1h' });

    const u1 = await request(app).post('/api/auth/register').send({
      name: 'User One',
      email: 'u1@example.com',
      password: 'Password123!'
    });
    user1Token = u1.body.token as string;

    const u2 = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'u2@example.com',
      password: 'Password123!'
    });
    user2Token = u2.body.token as string;

    const adminHash = await bcrypt.hash('AdminPass123!', 10);
    db.prepare(
      `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)`
    ).run('Admin User', 'admin@example.com', adminHash, 'admin');

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'AdminPass123!'
    });
    adminToken = adminLogin.body.token as string;
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated requests to booking endpoints with 401', async () => {
    expect((await request(app).post('/api/events/1/book').send({ tickets: 1 })).status).toBe(401);
    expect((await request(app).get('/api/bookings/me')).status).toBe(401);
    expect((await request(app).post('/api/bookings/1/cancel')).status).toBe(401);
  });

  it('books tickets, decrements seats, and lists logged-in user bookings', async () => {
    const createEventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'LIVE-01',
        name: 'Indie Festival',
        venue: 'Park Grounds',
        category: 'concert',
        dateTime: futureIso(10),
        ticketPrice: 55,
        seatsAvailable: 12
      });
    const eventId = createEventRes.body.event.id as number;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 2 });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking).toMatchObject({
      eventId,
      tickets: 2,
      totalPrice: 110,
      status: 'confirmed'
    });

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(eventsRes.body.events[0].seatsAvailable).toBe(10);

    const myBookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(myBookingsRes.status).toBe(200);
    expect(myBookingsRes.body.bookings).toHaveLength(1);
    expect(myBookingsRes.body.bookings[0]).toMatchObject({
      eventCode: 'LIVE-01',
      tickets: 2,
      totalPrice: 110,
      status: 'confirmed'
    });

    const user2BookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user2Token}`);
    expect(user2BookingsRes.status).toBe(200);
    expect(user2BookingsRes.body.bookings).toEqual([]);
  });

  it('rejects invalid ticket counts, overbooking, and past-event booking without changing seats', async () => {
    const upcomingRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CAP-01',
        name: 'Small Workshop',
        venue: 'Room 101',
        category: 'conference',
        dateTime: futureIso(4),
        ticketPrice: 40,
        seatsAvailable: 3
      });
    const upcomingId = upcomingRes.body.event.id as number;

    const pastRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'OLD-01',
        name: 'Past Event',
        venue: 'Room 102',
        category: 'conference',
        dateTime: pastIso(2),
        ticketPrice: 40,
        seatsAvailable: 20
      });
    const pastId = pastRes.body.event.id as number;

    expect(
      (
        await request(app)
          .post(`/api/events/${upcomingId}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ tickets: 0 })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post(`/api/events/${upcomingId}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ tickets: 1.5 })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post(`/api/events/${upcomingId}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ tickets: 5 })
      ).status
    ).toBe(400);

    expect(
      (
        await request(app)
          .post(`/api/events/${pastId}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ tickets: 1 })
      ).status
    ).toBe(400);

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(eventsRes.body.events[0].seatsAvailable).toBe(3);
  });

  it('enforces cancellation ownership, pre-start check, seat restoration, and single cancellation', async () => {
    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CAN-01',
        name: 'Comedy Special',
        venue: 'Laugh Club',
        category: 'theatre',
        dateTime: futureIso(6),
        ticketPrice: 30,
        seatsAvailable: 10
      });
    const eventId = createRes.body.event.id as number;

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 4 });
    const bookingId = bookRes.body.booking.id as number;

    // Another user gets 403 Forbidden
    const otherUserCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user2Token}`);
    expect(otherUserCancel.status).toBe(403);

    // Owner cancels -> 200 OK & seats restored
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('cancelled');

    const eventsRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(eventsRes.body.events[0].seatsAvailable).toBe(10);

    // Cancelling twice -> 409 Conflict
    const cancelAgainRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(cancelAgainRes.status).toBe(409);

    // Cannot cancel after event start
    const bookAgainRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ tickets: 1 });
    const secondBookingId = bookAgainRes.body.booking.id as number;

    await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dateTime: pastIso(1) });

    const lateCancelRes = await request(app)
      .post(`/api/bookings/${secondBookingId}/cancel`)
      .set('Authorization', `Bearer ${user1Token}`);
    expect(lateCancelRes.status).toBe(400);
  });
});
