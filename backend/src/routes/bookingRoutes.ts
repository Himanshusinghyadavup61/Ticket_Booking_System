import { Router } from 'express';
import type { BookingController } from '../controllers/bookingController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import type { AuthService } from '../services/authService.js';

/**
 * Creates Express router for protected /api/bookings endpoints.
 */
export function createBookingRouter(
  controller: BookingController,
  authService: AuthService
): Router {
  const router = Router();

  router.use(authenticate(authService));

  router.get('/me', controller.getMyBookings);
  router.post('/:id/cancel', controller.cancel);

  return router;
}
