import { Router } from 'express';
import { z } from 'zod';
import { adminController } from '../controllers/adminController';
import { serviceController } from '../controllers/serviceController';
import { authenticate, requireRole } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validateMiddleware';

const router = Router();

router.use(authenticate, requireRole('ADMIN'));

const idParamSchema = z.object({
  id: z.string().uuid('ID inválido'),
});

const dateRangeQuerySchema = z.object({
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'from debe tener formato YYYY-MM-DD')
    .optional(),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'to debe tener formato YYYY-MM-DD')
    .optional(),
});

const hhmmRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

const businessHoursSchema = z.object({
  hours: z.array(
    z.object({
      weekday: z.number().int().min(0).max(6),
      openTime: z.string().regex(hhmmRegex, 'openTime debe ser HH:mm'),
      closeTime: z.string().regex(hhmmRegex, 'closeTime debe ser HH:mm'),
    })
  ),
});

const timeBlockSchema = z.object({
  startAt: z.string().datetime({ offset: true, message: 'startAt debe ser ISO-8601 válido' }),
  endAt: z.string().datetime({ offset: true, message: 'endAt debe ser ISO-8601 válido' }),
  reason: z.string().trim().min(1, 'El motivo es requerido').max(255),
});

const appointmentStatusSchema = z.object({
  status: z.enum(['COMPLETED', 'NO_SHOW']),
});

router.get('/services', serviceController.listAdmin);
router.get('/agenda', validate({ query: dateRangeQuerySchema }), adminController.getAgenda);
router.get('/business-hours', adminController.getBusinessHours);
router.put(
  '/business-hours',
  validate({ body: businessHoursSchema }),
  adminController.updateBusinessHours
);
router.get('/time-blocks', adminController.listTimeBlocks);
router.post(
  '/time-blocks',
  validate({ body: timeBlockSchema }),
  adminController.createTimeBlock
);
router.delete(
  '/time-blocks/:id',
  validate({ params: idParamSchema }),
  adminController.deleteTimeBlock
);
router.get('/stats', validate({ query: dateRangeQuerySchema }), adminController.getStats);
router.patch(
  '/appointments/:id/status',
  validate({ params: idParamSchema, body: appointmentStatusSchema }),
  adminController.updateAppointmentStatus
);

export default router;
