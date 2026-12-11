import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type SqliteDatabase = Database.Database;

/**
 * Opens a file-backed SQLite database, configures integrity & concurrency pragmas,
 * and initializes the relational schema if tables do not yet exist.
 */
export function createDatabase(dbPath: string): SqliteDatabase {
  const resolvedPath = path.resolve(dbPath);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const db = new Database(resolvedPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  applySchema(db);
  return db;
}

/**
 * Reads and executes the SQL schema definition against the given SQLite connection.
 */
export function applySchema(db: SqliteDatabase): void {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schemaSql);
}
