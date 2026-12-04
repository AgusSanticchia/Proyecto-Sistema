import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/errors';

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err) {
    const pgErr = err as { code?: string; message?: string };
    if (pgErr.code === '23P01') {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'El horario solicitado ya se encuentra ocupado',
        },
      });
      return;
    }
    if (pgErr.code === '23505') {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'Ya existe un registro con los mismos datos únicos',
        },
      });
      return;
    }
    if (pgErr.code === '22P02') {
      res.status(400).json({
        error: {
          code: 'BAD_REQUEST',
          message: 'Identificador o formato de dato inválido',
        },
      });
      return;
    }
  }

  if (!env.isTest) {
    console.error('Unhandled error:', err);
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Error interno del servidor',
    },
  });
}
