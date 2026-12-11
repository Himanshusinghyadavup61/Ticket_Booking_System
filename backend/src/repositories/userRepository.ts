import type { SqliteDatabase } from '../db/connection.js';
import type { User, UserRole } from '../domain/types.js';

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

export interface IUserRepository {
  findByEmail(email: string): User | null;
  findById(id: number): User | null;
  create(data: CreateUserData): User;
}

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
}

function mapRowToUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at
  };
}

/**
 * SQLite-backed implementation of IUserRepository.
 */
export class SqliteUserRepository implements IUserRepository {
  constructor(private readonly db: SqliteDatabase) {}

  findByEmail(email: string): User | null {
    const row = this.db
      .prepare(
        `SELECT id, name, email, password_hash, role, created_at
         FROM users
         WHERE email = ? COLLATE NOCASE`
      )
      .get(email) as UserRow | undefined;

    return row ? mapRowToUser(row) : null;
  }

  findById(id: number): User | null {
    const row = this.db
      .prepare(
        `SELECT id, name, email, password_hash, role, created_at
         FROM users
         WHERE id = ?`
      )
      .get(id) as UserRow | undefined;

    return row ? mapRowToUser(row) : null;
  }

  create(data: CreateUserData): User {
    const result = this.db
      .prepare(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES (?, ?, ?, ?)`
      )
      .run(data.name, data.email, data.passwordHash, data.role);

    const created = this.findById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error('Failed to load newly created user');
    }
    return created;
  }
}
