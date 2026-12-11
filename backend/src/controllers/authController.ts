import type { Request, Response } from 'express';
import { z } from 'zod';
import type { AuthService } from '../services/authService.js';
import { asyncHandler, parseWithSchema } from '../utils/http.js';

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

  register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const input = parseWithSchema(registerSchema, req.body, 'Invalid registration payload');
    const result = await this.authService.register(input);
    res.status(201).json(result);
  });

  login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const input = parseWithSchema(loginSchema, req.body, 'Invalid login payload');
    const result = await this.authService.login(input);
    res.status(200).json(result);
  });
}
