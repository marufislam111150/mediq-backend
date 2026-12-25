import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth';
import {
  getDoctorQueue,
  callNextPatient,
  startConsultation,
  endConsultation,
  setDoctorStatus,
  addDelay,
} from '../../services/doctor.service';

const router = Router();

const statusSchema = z.object({
  status: z.enum(['AVAILABLE', 'BREAK', 'OFFLINE']),
});

const delaySchema = z.object({
  minutes: z.number().int().min(1).max(120),
});

// GET /doctors/me/queue
router.get(
  '/doctors/me/queue',
  requireAuth,
  requireRole('doctor'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await getDoctorQueue(req.user!.sub);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
);

// POST /doctors/me/next
router.post(
  '/doctors/me/next',
  requireAuth,
  requireRole('doctor'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await callNextPatient(req.user!.sub);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
);

// POST /consultations/:tokenId/start
router.post(
  '/consultations/:tokenId/start',
  requireAuth,
  requireRole('doctor'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await startConsultation(Number(req.params.tokenId), req.user!.sub);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
);

// POST /consultations/:tokenId/end
router.post(
  '/consultations/:tokenId/end',
  requireAuth,
  requireRole('doctor'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await endConsultation(Number(req.params.tokenId), req.user!.sub);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
);

// PUT /doctors/me/status
router.put(
  '/doctors/me/status',
  requireAuth,
  requireRole('doctor'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = statusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json({
          error: { code: 'VALIDATION_ERROR', message: 'status must be AVAILABLE, BREAK or OFFLINE' },
        });
      }
      const data = await setDoctorStatus(req.user!.sub, parsed.data.status);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
);

// POST /doctors/me/delay
router.post(
  '/doctors/me/delay',
  requireAuth,
  requireRole('doctor'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = delaySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(422).json({
          error: { code: 'VALIDATION_ERROR', message: 'minutes must be an integer between 1 and 120' },
        });
      }
      const data = await addDelay(req.user!.sub, parsed.data.minutes);
      res.json({ data });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
