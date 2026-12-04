import { Router } from 'express';
import adminRoutes from './adminRoutes';
import appointmentRoutes from './appointmentRoutes';
import authRoutes from './authRoutes';
import availabilityRoutes from './availabilityRoutes';
import serviceRoutes from './serviceRoutes';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

router.use('/auth', authRoutes);
router.use('/services', serviceRoutes);
router.use('/availability', availabilityRoutes);
router.use('/appointments', appointmentRoutes);
router.use('/admin', adminRoutes);

export default router;
