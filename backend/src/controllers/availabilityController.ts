import { NextFunction, Request, Response } from 'express';
import { availabilityService } from '../services/availabilityService';

export const availabilityController = {
  async getAvailability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { serviceId, date } = req.query as { serviceId: string; date: string };
      const data = await availabilityService.getAvailability(serviceId, date);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  },
};
