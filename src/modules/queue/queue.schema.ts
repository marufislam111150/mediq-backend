import { z } from 'zod';

// doctorId database-e integer id (UUID na)
export const walkInSchema = z.object({
  doctorId: z.coerce.number().int().positive('doctorId valid number hote hobe'),
  patientName: z.string().min(2, 'Patient er naam komporse 2 character hote hobe'),
  phone: z.string().regex(/^01[3-9]\d{8}$/, 'Phone number thik nei'),
  priority: z.enum(['normal', 'emergency']).optional(),
  reason: z.string().max(200).optional(),
});

export const tokenActionSchema = z
  .object({
    reason: z.string().max(200).optional(),
  })
  .default({});
