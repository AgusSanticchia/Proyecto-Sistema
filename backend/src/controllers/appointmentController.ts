import { NextFunction, Request, Response } from 'express';
import { appointmentService } from '../services/appointmentService';

export const appointmentController = {
  async book(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const appointment = await appointmentService.book(req.user!.userId, req.body);
      res.status(201).json({ appointment });
    } catch (err) {
      next(err);
    }
  },

  async listMine(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const appointments = await appointmentService.listMyAppointments(req.user!.userId);
      res.status(200).json({ appointments });
    } catch (err) {
      next(err);
    }
  },

  async reschedule(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const appointment = await appointmentService.reschedule(
        req.user!.userId,
        String(req.params.id),
        req.body.startAt
      );
      res.status(200).json({ appointment });
    } catch (err) {
      next(err);
    }
  },

  async cancel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const appointment = await appointmentService.cancel(req.user!, String(req.params.id));
      res.status(200).json({ appointment });
    } catch (err) {
      next(err);
    }
  },
};
