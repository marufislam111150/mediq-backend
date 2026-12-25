import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().min(2, 'Naam komporse 2 character hote hobe'),
  email: z.string().email('Email thik nai'),
  phone: z.string().regex(/^01[3-9]\d{8}$/, 'Phone number thik nai').optional(),
  password: z.string().min(8, 'Password komporse 8 character hote hobe'),
});

export const loginSchema = z.object({
  email: z.string().email('Email thik nai'),
  password: z.string().min(1, 'Password din'),
});