import 'dotenv/config';

export interface AppConfig {
  port: number;
  databasePath: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigin: string;
}

/**
 * Loads application configuration from environment variables with safe local defaults.
 */
export function loadConfig(): AppConfig {
  return {
    port: Number(process.env.PORT ?? 4000),
    databasePath: process.env.DATABASE_PATH ?? './data/ticket_booking.db',
    jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-change-in-production',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '24h',
    corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173'
  };
}
