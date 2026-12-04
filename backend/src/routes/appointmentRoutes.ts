import { Router } from 'express';
import { z } from 'zod';
import { appointmentController } from '../controllers/appointmentController';
import { authenticate, requireRole } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validateMiddleware';

const router = Router();

const idParamSchema = z.object({
  id: z.string().uuid('ID de turno inválido'),
});

const bookSchema = z.object({
  serviceId: z.string().uuid('serviceId inválido'),
  startAt: z.string().datetime({ offset: true, message: 'startAt debe ser ISO-8601 válido' }),
});

const rescheduleSchema = z.object({
  startAt: z.string().datetime({ offset: true, message: 'startAt debe ser ISO-8601 válido' }),
});

router.post(
  '/',
  authenticate,
  requireRole('CLIENT'),
  validate({ body: bookSchema }),
  appointmentController.book
);

router.get(
  '/me',
  authenticate,
  requireRole('CLIENT'),
  appointmentController.listMine
);

router.patch(
  '/:id/reschedule',
  authenticate,
  requireRole('CLIENT'),
  validate({ params: idParamSchema, body: rescheduleSchema }),
  appointmentController.reschedule
);

router.delete(
  '/:id',
  authenticate,
  requireRole('CLIENT', 'ADMIN'),
  validate({ params: idParamSchema }),
  appointmentController.cancel
);

export default router;
