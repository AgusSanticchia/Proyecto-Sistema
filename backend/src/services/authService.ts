import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { businessRepository } from '../repositories/businessRepository';
import { userRepository } from '../repositories/userRepository';
import { JwtPayload, UserDTO } from '../types';
import { ConflictError, NotFoundError, UnauthorizedError } from '../utils/errors';

function signToken(payload: JwtPayload): string {
  const options: SignOptions = {
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.jwtSecret, options);
}

function toUserDTO(user: {
  id: string;
  name: string;
  email: string;
  role: 'CLIENT' | 'ADMIN';
}): UserDTO {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export const authService = {
  async register(input: { name: string; email: string; password: string }) {
    const existing = await userRepository.findByEmail(input.email);
    if (existing) {
      throw new ConflictError('Ya existe una cuenta registrada con ese email');
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await userRepository.create({
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash,
      role: 'CLIENT',
    });

    const token = signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return { token, user: toUserDTO(user) };
  },

  async login(input: { email: string; password: string }) {
    const user = await userRepository.findByEmail(input.email.trim().toLowerCase());
    if (!user) {
      throw new UnauthorizedError('Email o contraseña incorrectos');
    }

    const validPassword = await bcrypt.compare(input.password, user.password_hash);
    if (!validPassword) {
      throw new UnauthorizedError('Email o contraseña incorrectos');
    }

    const token = signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    return { token, user: toUserDTO(user) };
  },

  async getProfile(userId: string) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError('Usuario no encontrado');
    }

    const business =
      user.role === 'ADMIN'
        ? await businessRepository.findByOwnerId(user.id)
        : await businessRepository.findPrimary();

    return {
      user: toUserDTO(user),
      business,
    };
  },
};
