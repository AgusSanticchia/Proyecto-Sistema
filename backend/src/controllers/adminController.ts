import { NextFunction, Request, Response } from 'express';
import { adminService } from '../services/adminService';

export const adminController = {
  async getAgenda(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { from, to } = req.query as { from?: string; to?: string };
      const data = await adminService.getAgenda(req.user!.userId, from, to);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  },

  async getBusinessHours(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await adminService.getBusinessHours(req.user!.userId);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  },

  async updateBusinessHours(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const hours = await adminService.updateBusinessHours(
        req.user!.userId,
        req.body.hours
      );
      res.status(200).json({ hours });
    } catch (err) {
      next(err);
    }
  },

  async listTimeBlocks(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const timeBlocks = await adminService.listTimeBlocks(req.user!.userId);
      res.status(200).json({ timeBlocks });
    } catch (err) {
      next(err);
    }
  },

  async createTimeBlock(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const timeBlock = await adminService.createTimeBlock(req.user!.userId, req.body);
      res.status(201).json({ timeBlock });
    } catch (err) {
      next(err);
    }
  },

  async deleteTimeBlock(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await adminService.deleteTimeBlock(req.user!.userId, String(req.params.id));
      res.status(200).json({ deleted: true });
    } catch (err) {
      next(err);
    }
  },

  async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { from, to } = req.query as { from?: string; to?: string };
      const stats = await adminService.getStats(req.user!.userId, from, to);
      res.status(200).json(stats);
    } catch (err) {
      next(err);
    }
  },

  async updateAppointmentStatus(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const appointment = await adminService.updateAppointmentStatus(
        req.user!.userId,
        String(req.params.id),
        req.body.status
      );
      res.status(200).json({ appointment });
    } catch (err) {
      next(err);
    }
  },
};
