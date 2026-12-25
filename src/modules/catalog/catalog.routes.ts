import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { listDoctors, listDepartments, getDoctorById } from '../../services/catalog.service';

export const catalogRouter = Router();

// GET /departments
catalogRouter.get(
  '/departments',
  asyncHandler(async (_req, res) => {
    res.json({ data: await listDepartments() });
  })
);

// GET /doctors?departmentId=1&search=Farhana
catalogRouter.get(
  '/doctors',
  asyncHandler(async (req, res) => {
    const data = await listDoctors({
      departmentId: req.query.departmentId ? Number(req.query.departmentId) : undefined,
      facilityId: req.query.facilityId ? Number(req.query.facilityId) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
    });
    res.json({ data });
  })
);

// GET /doctors/:id  (note: /doctors/me/queue alada router-e, age mount hoy)
catalogRouter.get(
  '/doctors/:id',
  asyncHandler(async (req, res) => {
    res.json({ data: await getDoctorById(Number(req.params.id)) });
  })
);
