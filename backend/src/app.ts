import cors from 'cors';
import express, { type Express } from 'express';
import { AuthController } from './controllers/authController.js';
import type { SqliteDatabase } from './db/connection.js';
import { errorHandler } from './middleware/errorHandler.js';
import { SqliteUserRepository } from './repositories/userRepository.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { AuthService } from './services/authService.js';

export interface CreateAppOptions {
  db: SqliteDatabase;
  jwtSecret: string;
  jwtExpiresIn?: string;
  corsOrigin?: string;
}

/**
 * Creates and configures the Express application instance without binding a port,
 * enabling isolated Supertest integration testing.
 */
export function createApp(options: CreateAppOptions): Express {
  const app = express();

  app.use(
    cors({
      origin: options.corsOrigin ?? '*'
    })
  );
  app.use(express.json());

  const userRepository = new SqliteUserRepository(options.db);
  const authService = new AuthService(userRepository, {
    jwtSecret: options.jwtSecret,
    jwtExpiresIn: options.jwtExpiresIn ?? '24h'
  });
  const authController = new AuthController(authService);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController));

  app.use(errorHandler);

  return app;
}
