import { NextFunction, Request, Response } from 'express';
import { serviceService } from '../services/serviceService';

export const serviceController = {
  async listPublic(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await serviceService.listPublic();
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  },

  async listAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const data = await serviceService.listForAdmin(req.user!.userId);
      res.status(200).json(data);
    } catch (err) {
      next(err);
    }
  },

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const service = await serviceService.create(req.user!.userId, req.body);
      res.status(201).json({ service });
    } catch (err) {
      next(err);
    }
  },

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const service = await serviceService.update(
        req.user!.userId,
        String(req.params.id),
        req.body
      );
      res.status(200).json({ service });
    } catch (err) {
      next(err);
    }
  },

  async deactivate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const service = await serviceService.deactivate(req.user!.userId, String(req.params.id));
      res.status(200).json({ service });
    } catch (err) {
      next(err);
    }
  },
};
