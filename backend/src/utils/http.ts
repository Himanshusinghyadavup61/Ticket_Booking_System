import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { z, type ZodTypeAny } from 'zod';
import { ValidationError } from '../domain/errors.js';

const positiveIdSchema = z.coerce.number().int().positive();

/**
 * Wraps an async Express route handler and forwards any rejected promise to next(err).
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Validates unknown input against a Zod schema and throws a domain ValidationError on failure.
 */
export function parseWithSchema<TSchema extends ZodTypeAny>(
  schema: TSchema,
  input: unknown,
  message: string
): z.infer<TSchema> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new ValidationError(message, parsed.error.flatten());
  }
  return parsed.data;
}

/**
 * Parses and validates a positive integer route parameter ID.
 */
export function parsePositiveId(rawId: unknown, resourceLabel = 'resource'): number {
  const parsed = positiveIdSchema.safeParse(rawId);
  if (!parsed.success) {
    throw new ValidationError(`Invalid ${resourceLabel} ID`, parsed.error.flatten());
  }
  return parsed.data;
}
