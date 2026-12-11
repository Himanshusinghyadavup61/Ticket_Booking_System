import cors from 'cors';
import express, { type Express } from 'express';
import { errorHandler } from './middleware/errorHandler.js';

export interface CreateAppOptions {
  corsOrigin?: string;
}

/**
 * Creates and configures the Express application instance without binding a port,
 * enabling isolated Supertest integration testing.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const app = express();

  app.use(
    cors({
      origin: options.corsOrigin ?? '*'
    })
  );
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use(errorHandler);

  return app;
}
