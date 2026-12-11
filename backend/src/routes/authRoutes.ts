import { Router } from 'express';
import type { AuthController } from '../controllers/authController.js';

/**
 * Creates Express router for /api/auth endpoints.
 */
export function createAuthRouter(controller: AuthController): Router {
  const router = Router();

  router.post('/register', controller.register);
  router.post('/login', controller.login);

  return router;
}
