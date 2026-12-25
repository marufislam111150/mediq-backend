import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import type { AuthUser } from '../types/auth';

type AppointmentRow = {
  id: number;
  patient_id: number;
  doctor_id: number;
  appointment_date: Date;
  appointment_time: Date;
  reason: string | null;
  status: string | null;
  created_at: Date | null;
};

// Database row কে API response এর সহজ format এ বদলায়
function toAppointment(a: AppointmentRow) {
  return {
    id: a.id,
    patientId: a.patient_id,
    doctorId: a.doctor_id,
    date: a.appointment_date.toISOString().slice(0, 10),
    time: a.appointment_time.toISOString().slice(11, 16),
    reason: a.reason,
    status: a.status,
    createdAt: a.created_at,
  };
}

export async function bookAppointment(
  patientUserId: string,
  input: { doctorId: number; date: string; time: string; reason?: string }
) {
  const patientId = Number(patientUserId);

  const doctor = await prisma.doctors.findUnique({ where: { id: input.doctorId } });
  if (!doctor) {
    throw new AppError(404, 'NOT_FOUND', 'Doctor paoa jay nai');
  }

  const appointmentDate = new Date(input.date);
  const appointmentTime = new Date(`1970-01-01T${input.time}:00.000Z`);

  // Ekই patient ekই doctor ekই somoy e duibar booking korte parbe na
  const duplicate = await prisma.appointments.findFirst({
    where: {
      patient_id: patientId,
      doctor_id: doctor.id,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      status: { in: ['booked', 'checked_in'] },
    },
  });
  if (duplicate) {
    throw new AppError(409, 'INVALID_STATE', 'Ei somoy e ei doctor er appointment ache');
  }

  const appointment = await prisma.appointments.create({
    data: {
      patient_id: patientId,
      doctor_id: doctor.id,
      facility_id: doctor.facility_id,
      appointment_date: appointmentDate,
      appointment_time: appointmentTime,
      reason: input.reason ?? null,
      status: 'booked',
    },
  });

  return toAppointment(appointment);
}

export async function getMyAppointments(patientUserId: string) {
  const rows = await prisma.appointments.findMany({
    where: { patient_id: Number(patientUserId) },
    orderBy: [{ appointment_date: 'desc' }, { appointment_time: 'desc' }],
  });

  return rows.map(toAppointment);
}

export async function cancelAppointment(user: AuthUser, appointmentId: number) {
  const appt = await prisma.appointments.findUnique({ where: { id: appointmentId } });
  if (!appt) {
    throw new AppError(404, 'NOT_FOUND', 'Appointment paoa jay nai');
  }

  // Patient shudhu nijer appointment cancel korte parbe
  if (user.role === 'patient' && appt.patient_id !== Number(user.sub)) {
    throw new AppError(403, 'FORBIDDEN', 'Ei appointment tomar nay');
  }

  if (appt.status === 'cancelled' || appt.status === 'completed') {
    throw new AppError(409, 'INVALID_STATE', 'Ei appointment ar cancel kora jabe na');
  }

  const updated = await prisma.appointments.update({
    where: { id: appointmentId },
    data: { status: 'cancelled' },
  });

  return toAppointment(updated);
}