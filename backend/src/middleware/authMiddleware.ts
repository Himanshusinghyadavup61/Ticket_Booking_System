import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../domain/errors.js';
import type { UserRole } from '../domain/types.js';
import type { AuthClaims, AuthService } from '../services/authService.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthClaims;
    }
  }
}

/**
 * Verifies the Bearer JWT token from the Authorization header and attaches req.user.
 */
export function authenticate(authService: AuthService) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedError('Missing or malformed Authorization header'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    try {
      req.user = authService.verifyToken(token);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Restricts route access to users holding one of the allowed roles.
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError('Insufficient permissions for this resource'));
      return;
    }

    next();
  };
}
