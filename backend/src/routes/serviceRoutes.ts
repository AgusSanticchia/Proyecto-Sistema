import { Router } from 'express';
import { z } from 'zod';
import { serviceController } from '../controllers/serviceController';
import { authenticate, requireRole } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validateMiddleware';

const router = Router();

const idParamSchema = z.object({
  id: z.string().uuid('ID de servicio inválido'),
});

const createServiceSchema = z.object({
  name: z.string().trim().min(2).max(160),
  durationMin: z.number().int().min(5).max(480),
  price: z.number().min(0).max(10_000_000),
});

const updateServiceSchema = z
  .object({
    name: z.string().trim().min(2).max(160).optional(),
    durationMin: z.number().int().min(5).max(480).optional(),
    price: z.number().min(0).max(10_000_000).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debes enviar al menos un campo para actualizar',
  });

router.get('/', serviceController.listPublic);
router.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate({ body: createServiceSchema }),
  serviceController.create
);
router.put(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate({ params: idParamSchema, body: updateServiceSchema }),
  serviceController.update
);
router.delete(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate({ params: idParamSchema }),
  serviceController.deactivate
);

export default router;
