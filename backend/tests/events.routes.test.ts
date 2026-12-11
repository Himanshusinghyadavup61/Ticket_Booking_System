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

describe('Events API (Integration)', () => {
  const jwtSecret = 'events-integration-secret';
  let tempDir: string;
  let db: SqliteDatabase;
  let app: Express;
  let userToken: string;
  let adminToken: string;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-events-api-'));
    db = createDatabase(path.join(tempDir, 'test.db'));
    app = createApp({ db, jwtSecret, jwtExpiresIn: '1h' });

    const userRes = await request(app).post('/api/auth/register').send({
      name: 'Regular User',
      email: 'user@example.com',
      password: 'Password123!'
    });
    userToken = userRes.body.token as string;

    const adminHash = await bcrypt.hash('AdminPass123!', 10);
    db.prepare(
      `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)`
    ).run('Admin User', 'admin@example.com', adminHash, 'admin');

    const adminRes = await request(app).post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'AdminPass123!'
    });
    adminToken = adminRes.body.token as string;
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('Authentication & Admin RBAC', () => {
    it('rejects unauthenticated requests to all event endpoints with 401', async () => {
      expect((await request(app).get('/api/events')).status).toBe(401);
      expect((await request(app).get('/api/events/search?name=test')).status).toBe(401);
      expect((await request(app).post('/api/events').send({})).status).toBe(401);
      expect((await request(app).put('/api/events/1').send({})).status).toBe(401);
      expect((await request(app).delete('/api/events/1')).status).toBe(401);
      expect((await request(app).post('/api/events/1/add-seats').send({ seats: 10 })).status).toBe(401);
    });

    it('rejects non-admin users from admin event endpoints with 403 Forbidden', async () => {
      const payload = {
        eventCode: 'RBAC-01',
        name: 'Blocked Event',
        venue: 'Hall',
        category: 'concert',
        dateTime: futureIso(5),
        ticketPrice: 40,
        seatsAvailable: 50
      };

      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send(payload);
      expect(createRes.status).toBe(403);

      const updateRes = await request(app)
        .put('/api/events/1')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Hacked' });
      expect(updateRes.status).toBe(403);

      const deleteRes = await request(app)
        .delete('/api/events/1')
        .set('Authorization', `Bearer ${userToken}`);
      expect(deleteRes.status).toBe(403);

      const addSeatsRes = await request(app)
        .post('/api/events/1/add-seats')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ seats: 10 });
      expect(addSeatsRes.status).toBe(403);
    });
  });

  describe('POST /api/events', () => {
    it('allows admin to create an event and enforces unique eventCode', async () => {
      const createRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EVT-100',
          name: 'Symphony Under Stars',
          venue: 'City Amphitheatre',
          category: 'concert',
          dateTime: futureIso(10),
          ticketPrice: 65,
          seatsAvailable: 200
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.event).toMatchObject({
        eventCode: 'EVT-100',
        name: 'Symphony Under Stars',
        venue: 'City Amphitheatre',
        category: 'concert',
        ticketPrice: 65,
        seatsAvailable: 200
      });

      const dupRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'evt-100',
          name: 'Another Show',
          venue: 'Another Venue',
          category: 'concert',
          dateTime: futureIso(12),
          ticketPrice: 30,
          seatsAvailable: 50
        });

      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('CONFLICT');
    });

    it('rejects invalid event creation payloads with 400', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: '',
          name: 'Bad Event',
          venue: 'Venue',
          category: 'concert',
          dateTime: 'not-a-date',
          ticketPrice: -10,
          seatsAvailable: -5
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/events & GET /api/events/search', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'PAST-99',
          name: 'Yesterday Concert',
          venue: 'Old Hall',
          category: 'concert',
          dateTime: pastIso(1),
          ticketPrice: 25,
          seatsAvailable: 10
        });

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'JAZZ-01',
          name: 'Blue Note Jazz',
          venue: 'Downtown Club',
          category: 'concert',
          dateTime: futureIso(4),
          ticketPrice: 45,
          seatsAvailable: 60
        });

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'CONF-01',
          name: 'Cloud Architecture Conf',
          venue: 'Metro Convention Center',
          category: 'conference',
          dateTime: futureIso(14),
          ticketPrice: 199,
          seatsAvailable: 300
        });
    });

    it('lists only upcoming events for authenticated users', async () => {
      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      const codes = (res.body.events as Array<{ eventCode: string }>).map((e) => e.eventCode);
      expect(codes).toEqual(['JAZZ-01', 'CONF-01']);
    });

    it('searches events by name, venue, category, date range, and price range', async () => {
      const byCategory = await request(app)
        .get('/api/events/search')
        .query({ category: 'conference' })
        .set('Authorization', `Bearer ${userToken}`);
      expect(byCategory.status).toBe(200);
      expect(byCategory.body.events).toHaveLength(1);
      expect(byCategory.body.events[0].eventCode).toBe('CONF-01');

      const byPriceAndVenue = await request(app)
        .get('/api/events/search')
        .query({ venue: 'downtown', minPrice: 20, maxPrice: 60 })
        .set('Authorization', `Bearer ${userToken}`);
      expect(byPriceAndVenue.status).toBe(200);
      expect(byPriceAndVenue.body.events).toHaveLength(1);
      expect(byPriceAndVenue.body.events[0].eventCode).toBe('JAZZ-01');

      const byDateRange = await request(app)
        .get('/api/events/search')
        .query({ startDate: futureIso(10), endDate: futureIso(20) })
        .set('Authorization', `Bearer ${userToken}`);
      expect(byDateRange.status).toBe(200);
      expect(byDateRange.body.events).toHaveLength(1);
      expect(byDateRange.body.events[0].eventCode).toBe('CONF-01');

      const withEmptyQueryParams = await request(app)
        .get('/api/events/search')
        .query({ name: '', venue: '', category: '', startDate: '', endDate: '', minPrice: '', maxPrice: '' })
        .set('Authorization', `Bearer ${userToken}`);
      expect(withEmptyQueryParams.status).toBe(200);
      expect(withEmptyQueryParams.body.events.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('PUT /api/events/:id, DELETE /api/events/:id, POST /api/events/:id/add-seats', () => {
    let eventId: number;
    let secondEventId: number;

    beforeEach(async () => {
      const res1 = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EDIT-01',
          name: 'Theatre Premiere',
          venue: 'Grand Stage',
          category: 'theatre',
          dateTime: futureIso(7),
          ticketPrice: 80,
          seatsAvailable: 40
        });
      eventId = res1.body.event.id as number;

      const res2 = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EDIT-02',
          name: 'Finals Match',
          venue: 'National Stadium',
          category: 'sports',
          dateTime: futureIso(11),
          ticketPrice: 120,
          seatsAvailable: 500
        });
      secondEventId = res2.body.event.id as number;
    });

    it('updates an event and rejects colliding eventCode with 409', async () => {
      const okRes = await request(app)
        .put(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'EDIT-01',
          name: 'Theatre Premiere (Matinee)',
          ticketPrice: 95
        });
      expect(okRes.status).toBe(200);
      expect(okRes.body.event.name).toBe('Theatre Premiere (Matinee)');
      expect(okRes.body.event.ticketPrice).toBe(95);

      const conflictRes = await request(app)
        .put(`/api/events/${secondEventId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'EDIT-01' });
      expect(conflictRes.status).toBe(409);
      expect(conflictRes.body.error.code).toBe('CONFLICT');
    });

    it('adds seats to an event and validates positive whole number seats', async () => {
      const addRes = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 50 });

      expect(addRes.status).toBe(200);
      expect(addRes.body.event.seatsAvailable).toBe(90);

      const badRes = await request(app)
        .post(`/api/events/${eventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ seats: 0 });
      expect(badRes.status).toBe(400);
    });

    it('deletes an event and returns 404 on subsequent delete', async () => {
      const delRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBe(200);

      const delAgainRes = await request(app)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delAgainRes.status).toBe(404);
    });
  });
});
