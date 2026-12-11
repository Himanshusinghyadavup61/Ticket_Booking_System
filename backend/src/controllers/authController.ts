import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ValidationError } from '../domain/errors.js';
import type { AuthService } from '../services/authService.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters')
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required')
});

/**
 * HTTP controller for user registration and login endpoints.
 */
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError('Invalid registration payload', parsed.error.flatten());
      }

      const result = await this.authService.register(parsed.data);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new ValidationError('Invalid login payload', parsed.error.flatten());
      }

      const result = await this.authService.login(parsed.data);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
