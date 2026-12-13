import { Router } from 'express';
import type { BookingController } from '../controllers/bookingController.js';
import type { EventController } from '../controllers/eventController.js';
import { authenticate, requireRole } from '../middleware/authMiddleware.js';
import type { AuthService } from '../services/authService.js';

/**
 * Creates Express router for protected /api/events endpoints.
 * Registers /search before /:id so static route matching takes precedence.
 */
export function createEventRouter(
  controller: EventController,
  bookingController: BookingController,
  authService: AuthService
): Router {
  const router = Router();
  const requireAdmin = requireRole('admin');

  router.use(authenticate(authService));

  router.get('/', controller.listUpcoming);
  router.get('/search', controller.search);
  router.post('/', requireAdmin, controller.create);
  router.put('/:id', requireAdmin, controller.update);
  router.delete('/:id', requireAdmin, controller.remove);
  router.post('/:id/add-seats', requireAdmin, controller.addSeats);
  router.post('/:id/book', bookingController.book);

  return router;
}
