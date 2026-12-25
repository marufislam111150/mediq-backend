import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { Events } from '../realtime/events';
import { toTokenView } from './queue.service';

// আজকের তারিখ (Bangladesh time) YYYY-MM-DD আকারে
function todayDhaka(): Date {
  const str = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  return new Date(str);
}

// Real: appointment check-in kore token banay
export async function checkInAppointment(appointmentId: number) {
  const tokenDate = todayDhaka();

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Appointment row lock
      await tx.$queryRaw`SELECT id FROM appointments WHERE id = ${appointmentId} FOR UPDATE`;

      const appt = await tx.appointments.findUnique({ where: { id: appointmentId } });
      if (!appt) {
        throw new AppError(404, 'NOT_FOUND', 'Appointment paoa jay nai');
      }
      if (appt.status !== 'booked') {
        throw new AppError(
          409,
          'INVALID_STATE',
          `Ei appointment er status ${appt.status}, check-in kora jabe na`
        );
      }

      // Doctor row lock, jate ekই সময়ে দুজন token না পায়
      await tx.$queryRaw`SELECT id FROM doctors WHERE id = ${appt.doctor_id} FOR UPDATE`;

      const doctor = await tx.doctors.findUnique({ where: { id: appt.doctor_id } });
      if (!doctor) {
        throw new AppError(404, 'NOT_FOUND', 'Doctor paoa jay nai');
      }

      // Aaj er sheshh token number + 1
      const last = await tx.tokens.findFirst({
        where: { doctor_id: appt.doctor_id, token_date: tokenDate },
        orderBy: { token_number: 'desc' },
      });
      const tokenNumber = (last?.token_number ?? 0) + 1;

      // Simple estimate: aage kotojon waiting + avg consultation
      const waitingAhead = await tx.tokens.count({
        where: {
          doctor_id: appt.doctor_id,
          token_date: tokenDate,
          status: { in: ['waiting', 'called', 'in_consultation'] },
        },
      });
      const estimatedWait = waitingAhead * (doctor.avg_consultation_minutes ?? 10);

      const patient = await tx.users.findUnique({ where: { id: appt.patient_id } });
      const token = await tx.tokens.create({
        data: {
          appointment_id: appt.id,
          patient_id: appt.patient_id,
          patient_name: patient?.full_name ?? null,
          patient_phone: patient?.phone ?? null,
          doctor_id: appt.doctor_id,
          facility_id: appt.facility_id,
          token_date: tokenDate,
          token_number: tokenNumber,
          qr_code: `MQ-${randomUUID()}`,
          priority: 'normal',
          status: 'waiting',
          estimated_wait_minutes: estimatedWait,
        },
      });

      await tx.appointments.update({
        where: { id: appt.id },
        data: { status: 'checked_in' },
      });

      return {
        ...toTokenView(token),
        id: appt.id,
        tokenId: token.id,
      };
    });
    Events.queueChanged(result.doctorId, 'check_in', result);
    return result;
  } catch (err) {
    // Same doctor, same date, same token number আগেই আছে
    if (err instanceof Prisma.PrismaClientKnownRequestError && (err as { code?: string }).code === 'P2002') {
      throw new AppError(409, 'TOKEN_CONFLICT', 'Token number ekbar e ghuran, abar chesta koro');
    }
    throw err;
  }
}

// Facility queue: aajker sob doctor er waiting/current/skipped count (real data)
export async function getFacilityQueue(facilityId: string | null) {
  const today = todayDhaka();
  const where = {
    token_date: today,
    ...(facilityId ? { facility_id: Number(facilityId) } : {}),
  };
  const [waiting, inConsultation, skipped, doctors] = await Promise.all([
    prisma.tokens.count({ where: { ...where, status: 'waiting' } }),
    prisma.tokens.count({ where: { ...where, status: { in: ['called', 'in_consultation'] } } }),
    prisma.tokens.count({ where: { ...where, status: 'skipped' } }),
    prisma.doctors.findMany({
      where: facilityId ? { facility_id: Number(facilityId) } : {},
      include: { users: true, departments: true },
      orderBy: { id: 'asc' },
    }),
  ]);
  const perDoctor = await Promise.all(
    doctors.map(async (d) => ({
      doctorId: d.id,
      name: d.users.full_name,
      department: d.departments.name,
      status: d.status,
      waiting: await prisma.tokens.count({
        where: { doctor_id: d.id, token_date: today, status: 'waiting' },
      }),
    }))
  );
  return {
    facilityId: facilityId ? Number(facilityId) : null,
    waiting,
    inConsultation,
    skipped,
    doctors: perDoctor,
  };
}

// Appointment reschedule: notun date/time, status booked thakbe
export async function rescheduleAppointment(
  appointmentId: string,
  newScheduledAt: string
) {
  const appt = await prisma.appointments.findUnique({
    where: { id: Number(appointmentId) },
  });
  if (!appt) {
    throw new AppError(404, 'NOT_FOUND', 'Appointment paoa jay nai');
  }
  if (['completed', 'cancelled', 'checked_in'].includes(appt.status ?? '')) {
    throw new AppError(409, 'INVALID_STATE', `Status ${appt.status} appointment reschedule kora jabe na`);
  }
  const when = new Date(newScheduledAt);
  if (Number.isNaN(when.getTime())) {
    throw new AppError(422, 'VALIDATION_ERROR', 'scheduledAt valid ISO date-time hote hobe');
  }
  const dateStr = when.toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
  const timeStr = when.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const updated = await prisma.appointments.update({
    where: { id: appt.id },
    data: {
      appointment_date: new Date(dateStr),
      appointment_time: new Date(`1970-01-01T${timeStr}:00.000Z`),
      status: 'booked',
    },
  });
  return {
    id: updated.id,
    date: updated.appointment_date.toISOString().slice(0, 10),
    time: updated.appointment_time.toISOString().slice(11, 16),
    status: updated.status,
  };
}
