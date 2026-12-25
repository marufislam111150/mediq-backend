import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { Events } from '../realtime/events';

// API তে AVAILABLE/BREAK/OFFLINE আসতে পারে, database এ যায় available/on_break/absent
const STATUS_MAP: Record<string, string> = {
  AVAILABLE: 'available',
  BREAK: 'on_break',
  OFFLINE: 'absent',
  available: 'available',
  on_break: 'on_break',
  absent: 'absent',
};

// আজকের তারিখ (Bangladesh time)
function todayDhaka(): Date {
  return new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' }));
}

// JWT er sub (users.id) diye doctors row khoje
async function getDoctorByUser(userId: string) {
  const doctor = await prisma.doctors.findUnique({ where: { user_id: Number(userId) } });
  if (!doctor) {
    throw new AppError(404, 'NOT_FOUND', 'Doctor profile paoa jay nai');
  }
  return doctor;
}

// Token ta ei doctor er kina check
async function getOwnedToken(tokenId: string | number, doctorId: number) {
  const token = await prisma.tokens.findUnique({ where: { id: Number(tokenId) } });
  if (!token) {
    throw new AppError(404, 'NOT_FOUND', 'Token paoa jay nai');
  }
  if (token.doctor_id !== doctorId) {
    throw new AppError(403, 'FORBIDDEN', 'Ei token tomar queue er na');
  }
  return token;
}

function toTokenView(t: {
  id: number;
  patient_id?: number | null;
  doctor_id?: number;
  token_number: number;
  status: string | null;
  priority: string | null;
  patient_name: string | null;
  estimated_wait_minutes: number | null;
}) {
  return {
    id: t.id,
    tokenId: t.id,
    patientId: t.patient_id ?? null,
    doctorId: t.doctor_id ?? null,
    tokenNumber: t.token_number,
    status: t.status,
    priority: t.priority,
    patientName: t.patient_name,
    estimatedWaitMinutes: t.estimated_wait_minutes,
  };
}

// Emergency আগে, তারপর token number ছোট থেকে বড়
// ('emergency' alphabetically 'normal' এর আগে, তাই priority asc)
const QUEUE_ORDER = [{ priority: 'asc' as const }, { token_number: 'asc' as const }];

// Doctor nijer queue dekhbe
export async function getDoctorQueue(userId: string) {
  const doctor = await getDoctorByUser(userId);
  const today = todayDhaka();
  const base = { doctor_id: doctor.id, token_date: today };

  const [current, waiting, skipped] = await Promise.all([
    prisma.tokens.findFirst({
      where: { ...base, status: { in: ['called', 'in_consultation'] } },
    }),
    prisma.tokens.findMany({
      where: { ...base, status: 'waiting' },
      orderBy: QUEUE_ORDER,
    }),
    prisma.tokens.count({ where: { ...base, status: 'skipped' } }),
  ]);

  return {
    doctorId: doctor.id,
    status: doctor.status,
    currentToken: current ? toTokenView(current) : null,
    waitingCount: waiting.length,
    waiting: waiting.map(toTokenView),
    skippedCount: skipped,
  };
}

// Porer patient ke call korbe (ekta somoy e ekjon e called/in_consultation thakbe)
export async function callNextPatient(userId: string) {
  const doctor = await getDoctorByUser(userId);
  const today = todayDhaka();
  const base = { doctor_id: doctor.id, token_date: today };

  const result = await prisma.$transaction(async (tx) => {
    // Doctor row lock, jate duijon ek sathe next patient na dhore
    await tx.$queryRaw`SELECT id FROM doctors WHERE id = ${doctor.id} FOR UPDATE`;

    const busy = await tx.tokens.findFirst({
      where: { ...base, status: { in: ['called', 'in_consultation'] } },
    });
    if (busy) {
      throw new AppError(409, 'INVALID_STATE', 'Ager patient er consultation shesh hoy nai');
    }

    const next = await tx.tokens.findFirst({
      where: { ...base, status: 'waiting' },
      orderBy: QUEUE_ORDER,
    });
    if (!next) {
      throw new AppError(404, 'NOT_FOUND', 'Queue e kono patient nei');
    }

    const updated = await tx.tokens.update({
      where: { id: next.id },
      data: { status: 'called', call_time: new Date() },
    });

    return toTokenView(updated);
  });
  Events.queueChanged(doctor.id, 'called', result);
  if (result.patientId) Events.approaching(result.patientId, result);
  return result;
}

// Patient ashle consultation shuru (called -> in_consultation)
export async function startConsultation(tokenId: number, userId?: string) {
  const doctor = await getDoctorByUser(userId ?? '');
  const token = await getOwnedToken(tokenId, doctor.id);

  if (token.status !== 'called') {
    throw new AppError(409, 'INVALID_STATE', `Token er status ${token.status}, consultation shuru kora jabe na`);
  }

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.tokens.update({
      where: { id: token.id },
      data: { status: 'in_consultation' },
    });
    await tx.doctors.update({
      where: { id: doctor.id },
      data: { status: 'in_consultation' },
    });
    return toTokenView(updated);
  });
  Events.queueChanged(doctor.id, 'in_consultation', result);
  return result;
}

// Consultation shesh (in_consultation -> completed)
export async function endConsultation(tokenId: number, userId?: string) {
  const doctor = await getDoctorByUser(userId ?? '');
  const token = await getOwnedToken(tokenId, doctor.id);

  if (token.status !== 'in_consultation') {
    throw new AppError(409, 'INVALID_STATE', `Token er status ${token.status}, consultation shesh kora jabe na`);
  }

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.tokens.update({
      where: { id: token.id },
      data: { status: 'completed', finish_time: new Date() },
    });

    if (token.appointment_id) {
      await tx.appointments.update({
        where: { id: token.appointment_id },
        data: { status: 'completed' },
      });
    }

    await tx.doctors.update({
      where: { id: doctor.id },
      data: { status: 'available' },
    });

    return toTokenView(updated);
  });
  Events.queueChanged(doctor.id, 'completed', result);
  return result;
}

// Doctor nijer status change korbe
export async function setDoctorStatus(userId: string, status: string) {
  const doctor = await getDoctorByUser(userId);
  const dbStatus = STATUS_MAP[status];
  if (!dbStatus) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Status thik nai');
  }

  const updated = await prisma.doctors.update({
    where: { id: doctor.id },
    data: { status: dbStatus },
  });

  const view = { doctorId: updated.id, status: updated.status };
  Events.doctorStatus(updated.id, view);
  Events.queueUpdated(updated.id, { ...view, action: 'doctor_status' });
  return view;
}

// Delay log e record korbe
export async function addDelay(userId: string, minutes: number) {
  const doctor = await getDoctorByUser(userId);

  const log = await prisma.delay_logs.create({
    data: {
      doctor_id: doctor.id,
      delay_minutes: minutes,
      reason: 'Doctor delay',
    },
  });

  const view = { doctorId: doctor.id, delayMinutes: log.delay_minutes };
  Events.queueUpdated(doctor.id, { ...view, action: 'delay' });
  return view;
}