import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ConflictError, UnauthorizedError } from '../domain/errors.js';
import type { PublicUser, User, UserRole } from '../domain/types.js';
import type { IUserRepository } from '../repositories/userRepository.js';

export interface AuthServiceOptions {
  jwtSecret: string;
  jwtExpiresIn: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthClaims {
  userId: number;
  email: string;
  role: UserRole;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt
  };
}

/**
 * Handles user registration, credential verification, and JWT issuance/verification.
 */
export class AuthService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly options: AuthServiceOptions
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const normalizedEmail = normalizeEmail(input.email);
    const existing = this.userRepository.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = this.userRepository.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: 'user'
    });

    return {
      user: toPublicUser(user),
      token: this.signToken(user)
    };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const normalizedEmail = normalizeEmail(input.email);
    const user = this.userRepository.findByEmail(normalizedEmail);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    return {
      user: toPublicUser(user),
      token: this.signToken(user)
    };
  }

  verifyToken(token: string): AuthClaims {
    if (!token) {
      throw new UnauthorizedError('Authentication token is required');
    }

    try {
      const decoded = jwt.verify(token, this.options.jwtSecret) as jwt.JwtPayload;
      const userId = Number(decoded.sub);
      if (!Number.isInteger(userId) || userId <= 0 || typeof decoded.email !== 'string') {
        throw new UnauthorizedError('Invalid authentication token');
      }

      const role: UserRole = decoded.role === 'admin' ? 'admin' : 'user';
      return {
        userId,
        email: decoded.email,
        role
      };
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError('Invalid or expired authentication token');
    }
  }

  private signToken(user: User): string {
    return jwt.sign(
      {
        email: user.email,
        role: user.role
      },
      this.options.jwtSecret,
      {
        subject: String(user.id),
        expiresIn: this.options.jwtExpiresIn as jwt.SignOptions['expiresIn']
      }
    );
  }
}
