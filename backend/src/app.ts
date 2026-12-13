import cors from 'cors';
import express, { type Express } from 'express';
import { AuthController } from './controllers/authController.js';
import { BookingController } from './controllers/bookingController.js';
import { EventController } from './controllers/eventController.js';
import type { SqliteDatabase } from './db/connection.js';
import { errorHandler } from './middleware/errorHandler.js';
import { SqliteBookingRepository } from './repositories/bookingRepository.js';
import { SqliteEventRepository } from './repositories/eventRepository.js';
import { SqliteUserRepository } from './repositories/userRepository.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createBookingRouter } from './routes/bookingRoutes.js';
import { createEventRouter } from './routes/eventRoutes.js';
import { AuthService } from './services/authService.js';
import { BookingService } from './services/bookingService.js';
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
  const bookingRepository = new SqliteBookingRepository(options.db);

  const authService = new AuthService(userRepository, {
    jwtSecret: options.jwtSecret,
    jwtExpiresIn: options.jwtExpiresIn ?? '24h'
  });
  const eventService = new EventService(eventRepository);
  const bookingService = new BookingService(bookingRepository);

  const authController = new AuthController(authService);
  const eventController = new EventController(eventService);
  const bookingController = new BookingController(bookingService);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController));
  app.use('/api/events', createEventRouter(eventController, bookingController, authService));
  app.use('/api/bookings', createBookingRouter(bookingController, authService));

  app.use(errorHandler);

  return app;
}
