import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import express, { type Express } from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDatabase, type SqliteDatabase } from '../src/db/connection.js';
import { authenticate, requireRole } from '../src/middleware/authMiddleware.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { SqliteUserRepository } from '../src/repositories/userRepository.js';
import { AuthService } from '../src/services/authService.js';

describe('Authentication API & Middleware (Integration)', () => {
  const jwtSecret = 'integration-test-jwt-secret';
  let tempDir: string;
  let db: SqliteDatabase;
  let app: Express;
  let guardTestApp: Express;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-auth-api-'));
    db = createDatabase(path.join(tempDir, 'test.db'));
    app = createApp({ db, jwtSecret, jwtExpiresIn: '1h' });

    const userRepo = new SqliteUserRepository(db);
    const authService = new AuthService(userRepo, { jwtSecret, jwtExpiresIn: '1h' });

    guardTestApp = express();
    guardTestApp.use(express.json());
    guardTestApp.get('/protected', authenticate(authService), (req, res) => {
      res.status(200).json({ user: req.user });
    });
    guardTestApp.get(
      '/admin-only',
      authenticate(authService),
      requireRole('admin'),
      (req, res) => {
        res.status(200).json({ ok: true, adminId: req.user?.userId });
      }
    );
    guardTestApp.use(errorHandler);
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('POST /api/auth/register', () => {
    it('registers a new user and returns 201 with user details and token', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: 'Jane Doe',
        email: 'jane@example.com',
        password: 'StrongPassword123'
      });

      expect(response.status).toBe(201);
      expect(response.body.user).toMatchObject({
        name: 'Jane Doe',
        email: 'jane@example.com',
        role: 'user'
      });
      expect(response.body.user.id).toBeTypeOf('number');
      expect(response.body.user.passwordHash).toBeUndefined();
      expect(response.body.token).toBeTypeOf('string');
    });

    it('rejects duplicate email registration with 409 Conflict', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Jane Doe',
        email: 'jane@example.com',
        password: 'StrongPassword123'
      });

      const duplicateRes = await request(app).post('/api/auth/register').send({
        name: 'Jane Two',
        email: 'JANE@example.com',
        password: 'AnotherPassword123'
      });

      expect(duplicateRes.status).toBe(409);
      expect(duplicateRes.body.error.code).toBe('CONFLICT');
    });

    it('rejects invalid registration payload with 400 ValidationError', async () => {
      const response = await request(app).post('/api/auth/register').send({
        name: '',
        email: 'not-an-email',
        password: '123'
      });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in a registered user and returns 200 with JWT token', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Jane Doe',
        email: 'jane@example.com',
        password: 'StrongPassword123'
      });

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'jane@example.com',
        password: 'StrongPassword123'
      });

      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.email).toBe('jane@example.com');
      expect(loginRes.body.user.passwordHash).toBeUndefined();
      expect(loginRes.body.token).toBeTypeOf('string');
    });

    it('rejects invalid credentials with 401 Unauthorized', async () => {
      await request(app).post('/api/auth/register').send({
        name: 'Jane Doe',
        email: 'jane@example.com',
        password: 'StrongPassword123'
      });

      const wrongPassRes = await request(app).post('/api/auth/login').send({
        email: 'jane@example.com',
        password: 'WrongPassword!'
      });

      expect(wrongPassRes.status).toBe(401);
      expect(wrongPassRes.body.error.code).toBe('UNAUTHORIZED');
    });
  });

  describe('JWT Middleware & Admin Role Guard', () => {
    it('rejects requests with missing or invalid JWT with 401 Unauthorized', async () => {
      const missingRes = await request(guardTestApp).get('/protected');
      expect(missingRes.status).toBe(401);

      const malformedRes = await request(guardTestApp)
        .get('/protected')
        .set('Authorization', 'Token abc');
      expect(malformedRes.status).toBe(401);

      const invalidRes = await request(guardTestApp)
        .get('/protected')
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(invalidRes.status).toBe(401);
    });

    it('denies non-admin users from admin-only endpoints with 403 Forbidden', async () => {
      const registerRes = await request(app).post('/api/auth/register').send({
        name: 'Regular User',
        email: 'user@example.com',
        password: 'UserPass123'
      });
      const userToken = registerRes.body.token as string;

      const protectedRes = await request(guardTestApp)
        .get('/protected')
        .set('Authorization', `Bearer ${userToken}`);
      expect(protectedRes.status).toBe(200);
      expect(protectedRes.body.user.role).toBe('user');

      const adminRes = await request(guardTestApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${userToken}`);
      expect(adminRes.status).toBe(403);
      expect(adminRes.body.error.code).toBe('FORBIDDEN');
    });

    it('allows admin users to access admin-only endpoints', async () => {
      const passwordHash = await bcrypt.hash('AdminPass123!', 10);
      db.prepare(
        `INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)`
      ).run('Admin User', 'admin@example.com', passwordHash, 'admin');

      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'admin@example.com',
        password: 'AdminPass123!'
      });
      expect(loginRes.status).toBe(200);
      const adminToken = loginRes.body.token as string;

      const adminRes = await request(guardTestApp)
        .get('/admin-only')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);
      expect(adminRes.body.ok).toBe(true);
    });
  });
});
