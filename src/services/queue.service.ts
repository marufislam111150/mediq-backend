import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { Events } from '../realtime/events';

// Real queue service (25 Dec 2026 fix): sob kaj database-e hoy, fake data nai.
// Token status: waiting -> called -> in_consultation -> completed
//               waiting/called -> skipped -> waiting (restore) / called (recall)
// Priority: normal | emergency (emergency age call hoy)

export type WalkInInput = {
  doctorId: number;
  patientName: string;
  phone: string;
  priority?: 'normal' | 'emergency';
  reason?: string;
};

type TokenRow = {
  id: number;
  appointment_id: number | null;
  patient_id: number | null;
  doctor_id: number;
  token_number: number;
  qr_code: string | null;
  priority: string | null;
  status: string | null;
  estimated_wait_minutes: number | null;
  patient_name: string | null;
  patient_phone: string | null;
  facility_id: number | null;
};

function todayDhaka(): Date {
  return new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }));
}

export function toTokenView(t: TokenRow) {
  return {
    id: t.id,
    tokenId: t.id,
    appointmentId: t.appointment_id,
    patientId: t.patient_id,
    doctorId: t.doctor_id,
    tokenNumber: t.token_number,
    tokenLabel: `${t.priority === 'emergency' ? 'E' : 'C'}-${t.token_number}`,
    status: t.status,
    priority: t.priority,
    isEmergency: t.priority === 'emergency',
    patientName: t.patient_name,
    patientPhone: t.patient_phone,
    qrCode: t.qr_code,
    estimatedWaitMinutes: t.estimated_wait_minutes,
  };
}

// Emergency age, tarpor token number choto theke boro
const QUEUE_ORDER = [{ priority: 'asc' as const }, { token_number: 'asc' as const }];

async function audit(
  tx: Prisma.TransactionClient,
  token: TokenRow,
  actorId: string | number | null,
  action: string,
  oldStatus: string | null,
  newStatus: string | null
) {
  await tx.audit_logs.create({
    data: {
      facility_id: token.facility_id,
      actor_id: actorId === null ? null : Number(actorId),
      action: action.slice(0, 50),
      token_id: token.id,
      old_status: oldStatus,
      new_status: newStatus,
    },
  });
}

// Patient nijer live queue status: amar token, ekhon ke cholche,
// amar age kotojon, anumanik opekkha koto minute
export async function getMyQueue(patientId: string) {
  const today = todayDhaka();
  const mine = await prisma.tokens.findFirst({
    where: {
      patient_id: Number(patientId),
      token_date: today,
      status: { in: ['waiting', 'called', 'in_consultation', 'skipped'] },
    },
    orderBy: { id: 'desc' },
    include: {
      doctors: {
        include: { users: true, departments: true, facilities: true },
      },
    },
  });

  if (!mine) {
    return {
      hasToken: false,
      token: null,
      currentServing: null,
      patientsAhead: 0,
      estimatedWaitMin: 0,
    };
  }

  const base = { doctor_id: mine.doctor_id, token_date: today };
  const [current, waiting] = await Promise.all([
    prisma.tokens.findFirst({
      where: { ...base, status: { in: ['called', 'in_consultation'] } },
    }),
    prisma.tokens.findMany({
      where: { ...base, status: 'waiting' },
      orderBy: QUEUE_ORDER,
      select: { id: true },
    }),
  ]);

  const avg = mine.doctors.avg_consultation_minutes ?? 10;
  let patientsAhead = 0;
  if (mine.status === 'waiting') {
    const idx = waiting.findIndex((w) => w.id === mine.id);
    patientsAhead = (idx === -1 ? waiting.length : idx) + (current ? 1 : 0);
  }
  const estimatedWaitMin =
    mine.status === 'called' || mine.status === 'in_consultation'
      ? 0
      : patientsAhead * avg;

  return {
    hasToken: true,
    token: toTokenView(mine),
    tokenId: mine.id,
    tokenNumber: mine.token_number,
    status: mine.status,
    doctor: {
      id: mine.doctors.id,
      name: mine.doctors.users.full_name,
      department: mine.doctors.departments.name,
      roomNo: mine.doctors.room_no,
      facility: mine.doctors.facilities?.name ?? null,
      avgConsultationMinutes: avg,
    },
    currentServing: current ? toTokenView(current) : null,
    patientsAhead,
    estimatedWaitMin,
  };
}

// Receptionist walk-in patient-er token banabe (appointment chara)
export async function createWalkIn(receptionistId: string, input: WalkInInput) {
  const tokenDate = todayDhaka();
  try {
    const token = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM doctors WHERE id = ${input.doctorId} FOR UPDATE`;
      const doctor = await tx.doctors.findUnique({ where: { id: input.doctorId } });
      if (!doctor) {
        throw new AppError(404, 'NOT_FOUND', 'Doctor paoa jay nai');
      }

      const last = await tx.tokens.findFirst({
        where: { doctor_id: doctor.id, token_date: tokenDate },
        orderBy: { token_number: 'desc' },
      });
      const waitingAhead = await tx.tokens.count({
        where: {
          doctor_id: doctor.id,
          token_date: tokenDate,
          status: { in: ['waiting', 'called', 'in_consultation'] },
        },
      });

      const created = await tx.tokens.create({
        data: {
          patient_id: null,
          patient_name: input.patientName,
          patient_phone: input.phone,
          doctor_id: doctor.id,
          facility_id: doctor.facility_id,
          token_date: tokenDate,
          token_number: (last?.token_number ?? 0) + 1,
          qr_code: `MQ-${randomUUID()}`,
          priority: input.priority ?? 'normal',
          status: 'waiting',
          estimated_wait_minutes: waitingAhead * (doctor.avg_consultation_minutes ?? 10),
        },
      });
      await audit(tx, created, receptionistId, 'walk_in_created', null, 'waiting');
      return created;
    });

    const view = toTokenView(token);
    Events.queueChanged(token.doctor_id, 'walk_in', view);
    return view;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && (err as { code?: string }).code === 'P2002') {
      throw new AppError(409, 'TOKEN_CONFLICT', 'Token number conflict, abar chesta koro');
    }
    throw err;
  }
}

async function getTokenOr404(tokenId: string | number) {
  const token = await prisma.tokens.findUnique({ where: { id: Number(tokenId) } });
  if (!token) {
    throw new AppError(404, 'NOT_FOUND', 'Token paoa jay nai');
  }
  return token;
}

// Doctor/receptionist token skip korbe (patient ashe nai / pore asbe)
export async function skipToken(tokenId: string, actorId?: string, _reason?: string) {
  const token = await getTokenOr404(tokenId);
  if (!['waiting', 'called'].includes(token.status ?? '')) {
    throw new AppError(409, 'INVALID_STATE', `Status ${token.status} token skip kora jabe na`);
  }
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.tokens.update({
      where: { id: token.id },
      data: { status: 'skipped' },
    });
    await audit(tx, u, actorId ?? null, 'token_skipped', token.status, 'skipped');
    return u;
  });
  const view = toTokenView(updated);
  Events.queueChanged(updated.doctor_id, 'skipped', view);
  return view;
}

// Skipped/called token abar call kora (ek somoy ekjon-i called thakbe)
export async function recallToken(tokenId: string, actorId?: string, _reason?: string) {
  const token = await getTokenOr404(tokenId);
  if (!['skipped', 'waiting', 'called'].includes(token.status ?? '')) {
    throw new AppError(409, 'INVALID_STATE', `Status ${token.status} token recall kora jabe na`);
  }
  const updated = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM doctors WHERE id = ${token.doctor_id} FOR UPDATE`;
    const busy = await tx.tokens.findFirst({
      where: {
        doctor_id: token.doctor_id,
        token_date: token.token_date,
        status: { in: ['called', 'in_consultation'] },
        id: { not: token.id },
      },
    });
    if (busy) {
      throw new AppError(409, 'INVALID_STATE', 'Ager patient er consultation shesh hoy nai');
    }
    const u = await tx.tokens.update({
      where: { id: token.id },
      data: { status: 'called', call_time: new Date() },
    });
    await audit(tx, u, actorId ?? null, 'token_recalled', token.status, 'called');
    return u;
  });
  const view = toTokenView(updated);
  Events.queueChanged(updated.doctor_id, 'recalled', view);
  return view;
}

// Missed/skipped token queue-te firiye ana (waiting)
export async function restoreToken(tokenId: string, actorId?: string, _reason?: string) {
  const token = await getTokenOr404(tokenId);
  if (token.status !== 'skipped') {
    throw new AppError(409, 'INVALID_STATE', `Status ${token.status} token restore kora jabe na`);
  }
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.tokens.update({
      where: { id: token.id },
      data: { status: 'waiting' },
    });
    await audit(tx, u, actorId ?? null, 'token_restored', token.status, 'waiting');
    return u;
  });
  const view = toTokenView(updated);
  Events.queueChanged(updated.doctor_id, 'restored', view);
  return view;
}

// Emergency priority: queue-r age jabe, audit log-e ke dilo + karon thakbe
export async function markEmergency(tokenId: string, actorId?: string, reason?: string) {
  const token = await getTokenOr404(tokenId);
  if (!['waiting', 'skipped'].includes(token.status ?? '')) {
    throw new AppError(409, 'INVALID_STATE', `Status ${token.status} token emergency kora jabe na`);
  }
  const updated = await prisma.$transaction(async (tx) => {
    const u = await tx.tokens.update({
      where: { id: token.id },
      data: { priority: 'emergency', status: 'waiting' },
    });
    await audit(
      tx,
      u,
      actorId ?? null,
      reason ? `emergency: ${reason}` : 'emergency_priority',
      token.status,
      'waiting'
    );
    return u;
  });
  const view = toTokenView(updated);
  Events.queueChanged(updated.doctor_id, 'emergency', view);
  return view;
}
