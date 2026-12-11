import cors from 'cors';
import express, { type Express } from 'express';
import { AuthController } from './controllers/authController.js';
import { EventController } from './controllers/eventController.js';
import type { SqliteDatabase } from './db/connection.js';
import { errorHandler } from './middleware/errorHandler.js';
import { SqliteEventRepository } from './repositories/eventRepository.js';
import { SqliteUserRepository } from './repositories/userRepository.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createEventRouter } from './routes/eventRoutes.js';
import { AuthService } from './services/authService.js';
import { EventService } from './services/eventService.js';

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
  const eventRepository = new SqliteEventRepository(options.db);

  const authService = new AuthService(userRepository, {
    jwtSecret: options.jwtSecret,
    jwtExpiresIn: options.jwtExpiresIn ?? '24h'
  });
  const eventService = new EventService(eventRepository);

  const authController = new AuthController(authService);
  const eventController = new EventController(eventService);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController));
  app.use('/api/events', createEventRouter(eventController, authService));

  app.use(errorHandler);

  return app;
}
