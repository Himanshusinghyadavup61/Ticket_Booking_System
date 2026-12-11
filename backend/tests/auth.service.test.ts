import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type SqliteDatabase } from '../src/db/connection.js';
import { ConflictError, UnauthorizedError } from '../src/domain/errors.js';
import { SqliteUserRepository } from '../src/repositories/userRepository.js';
import { AuthService } from '../src/services/authService.js';

describe('AuthService (Unit & Repository)', () => {
  let tempDir: string;
  let db: SqliteDatabase;
  let userRepo: SqliteUserRepository;
  let authService: AuthService;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-booking-auth-unit-'));
    db = createDatabase(path.join(tempDir, 'test.db'));
    userRepo = new SqliteUserRepository(db);
    authService = new AuthService(userRepo, {
      jwtSecret: 'test-jwt-secret-key',
      jwtExpiresIn: '1h'
    });
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('registers a user, hashes the password, and returns a JWT without passwordHash', async () => {
    const result = await authService.register({
      name: 'Alice Smith',
      email: 'Alice@example.com',
      password: 'Password123!'
    });

    expect(result.user.id).toBeGreaterThan(0);
    expect(result.user.name).toBe('Alice Smith');
    expect(result.user.email).toBe('alice@example.com');
    expect(result.user.role).toBe('user');
    expect((result.user as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
    expect(typeof result.token).toBe('string');
    expect(result.token.length).toBeGreaterThan(20);

    const storedUser = userRepo.findByEmail('alice@example.com');
    expect(storedUser).not.toBeNull();
    expect(storedUser!.passwordHash).not.toBe('Password123!');
    expect(await bcrypt.compare('Password123!', storedUser!.passwordHash)).toBe(true);
  });

  it('rejects duplicate email registration (case-insensitive) with ConflictError', async () => {
    await authService.register({
      name: 'Alice Smith',
      email: 'alice@example.com',
      password: 'Password123!'
    });

    await expect(
      authService.register({
        name: 'Alice Clone',
        email: 'ALICE@example.com',
        password: 'AnotherPassword123!'
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('logs in an existing user with valid credentials and returns a verifiable JWT', async () => {
    await authService.register({
      name: 'Bob Jones',
      email: 'bob@example.com',
      password: 'SecretPass123!'
    });

    const result = await authService.login({
      email: 'BOB@example.com',
      password: 'SecretPass123!'
    });

    expect(result.user.email).toBe('bob@example.com');
    expect(result.user.role).toBe('user');
    expect((result.user as unknown as Record<string, unknown>).passwordHash).toBeUndefined();

    const claims = authService.verifyToken(result.token);
    expect(claims.userId).toBe(result.user.id);
    expect(claims.email).toBe('bob@example.com');
    expect(claims.role).toBe('user');
  });

  it('rejects login with invalid password or unknown email using UnauthorizedError', async () => {
    await authService.register({
      name: 'Bob Jones',
      email: 'bob@example.com',
      password: 'SecretPass123!'
    });

    await expect(
      authService.login({ email: 'bob@example.com', password: 'WrongPassword!' })
    ).rejects.toBeInstanceOf(UnauthorizedError);

    await expect(
      authService.login({ email: 'missing@example.com', password: 'SecretPass123!' })
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('rejects invalid or tampered JWT tokens with UnauthorizedError', () => {
    expect(() => authService.verifyToken('not.a.valid.jwt')).toThrow(UnauthorizedError);
    expect(() => authService.verifyToken('')).toThrow(UnauthorizedError);
  });
});
