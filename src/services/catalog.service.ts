import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';

// Doctor/department list (booking screen-er jonno). Public read-only:
// ekhane kono password/personal data jay na.

export async function listDepartments() {
  const rows = await prisma.departments.findMany({
    orderBy: { name: 'asc' },
    include: {
      facilities: true,
      _count: { select: { doctors: true } },
    },
  });
  return rows.map((d) => ({
    id: d.id,
    name: d.name,
    description: d.description,
    facilityId: d.facility_id,
    facilityName: d.facilities?.name ?? null,
    doctorCount: d._count.doctors,
  }));
}

export async function listDoctors(query: {
  departmentId?: number;
  facilityId?: number;
  search?: string;
}) {
  const rows = await prisma.doctors.findMany({
    where: {
      ...(query.departmentId ? { department_id: query.departmentId } : {}),
      ...(query.facilityId ? { facility_id: query.facilityId } : {}),
      ...(query.search
        ? {
            OR: [
              { users: { full_name: { contains: query.search, mode: 'insensitive' } } },
              { specialization: { contains: query.search, mode: 'insensitive' } },
              { departments: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    orderBy: { id: 'asc' },
    include: {
      users: true,
      departments: true,
      facilities: true,
      doctor_schedules: { orderBy: { day_of_week: 'asc' } },
    },
  });
  return rows.map((d) => ({
    id: d.id,
    userId: d.user_id,
    name: d.users.full_name,
    departmentId: d.department_id,
    department: d.departments.name,
    specialization: d.specialization,
    roomNo: d.room_no,
    fee: d.fee,
    avgConsultationMinutes: d.avg_consultation_minutes,
    status: d.status,
    facilityId: d.facility_id,
    facilityName: d.facilities?.name ?? null,
    schedules: d.doctor_schedules.map((s) => ({
      dayOfWeek: s.day_of_week,
      startTime: s.start_time.toISOString().slice(11, 16),
      endTime: s.end_time.toISOString().slice(11, 16),
      maxPatients: s.max_patients,
    })),
  }));
}

export async function getDoctorById(id: number) {
  const all = await listDoctors({});
  const found = all.find((d) => d.id === id);
  if (!found) {
    throw new AppError(404, 'NOT_FOUND', 'Doctor paoa jay nai');
  }
  return found;
}
