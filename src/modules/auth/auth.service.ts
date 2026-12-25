import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { signAccessToken } from '../../utils/jwt';
import type { Role } from '../../types/auth';

const SALT_ROUNDS = 12;

// Response e password_hash kakhono jabe na
function toPublicUser(user: {
  id: number;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  created_at: Date | null;
}) {
  return {
    id: user.id,
    name: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    createdAt: user.created_at,
  };
}

export async function registerPatient(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
}) {
  const email = input.email.toLowerCase().trim();

  const existing = await prisma.users.findUnique({ where: { email } });
  if (existing) {
    throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'Ei email diye already account ache');
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  const user = await prisma.users.create({
    data: {
      full_name: input.name,
      email,
      phone: input.phone ?? null,
      password_hash: passwordHash,
      role: 'patient',
    },
  });

  return toPublicUser(user);
}

export async function login(input: { email: string; password: string }) {
  const email = input.email.toLowerCase().trim();

  const user = await prisma.users.findUnique({ where: { email } });
  if (!user || !user.is_active) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email ba password vul');
  }

  const ok = await bcrypt.compare(input.password, user.password_hash);
  if (!ok) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email ba password vul');
  }

  const token = signAccessToken({
    id: String(user.id),
    role: user.role as Role,
    facilityId: user.facility_id ? String(user.facility_id) : null,
  });

  return { token, user: toPublicUser(user) };
}

export async function getMe(userId: string | number) {
  const user = await prisma.users.findUnique({ where: { id: Number(userId) } });
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User paoa jay nai');
  }
  return toPublicUser(user);
}