import { Router } from 'express';
import { z } from 'zod';
import { availabilityController } from '../controllers/availabilityController';
import { authenticate } from '../middlewares/authMiddleware';
import { validate } from '../middlewares/validateMiddleware';

const router = Router();

const availabilityQuerySchema = z.object({
  serviceId: z.string().uuid('serviceId inválido'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date debe tener formato YYYY-MM-DD'),
});

router.get(
  '/',
  authenticate,
  validate({ query: availabilityQuerySchema }),
  availabilityController.getAvailability
);

export default router;
