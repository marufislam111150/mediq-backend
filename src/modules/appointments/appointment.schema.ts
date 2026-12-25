import { z } from 'zod';

export const bookingSchema = z.object({
  doctorId: z.coerce.number().int().positive('Doctor ID thik nai'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date YYYY-MM-DD format e dao'),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time HH:mm format e dao'),
  reason: z.string().max(500).optional(),
});