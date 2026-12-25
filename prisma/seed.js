// MediQ demo seed — frontend mock data-r sathe miliye.
// Chalano: npm run db:seed   (DATABASE_URL set thakte hobe)
// Idempotent: bar bar chalale duplicate hobe na (email/name diye upsert).
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// Demo password (shudhu demo/defense-er jonno; real user-er jonno na)
const DEMO = {
  patient: { name: 'Md. Maruf Islam', email: 'patient@mediq.demo', phone: '01712345678', password: 'Patient12345' },
  receptionist: { name: 'Demo Receptionist', email: 'reception@mediq.demo', phone: '01712345679', password: 'Recep12345' },
  admin: { name: 'Demo Admin', email: 'admin@mediq.demo', phone: '01712345670', password: 'Admin12345' },
};

const DOCTORS = [
  { name: 'Dr. Farhana Rahman', email: 'farhana@mediq.demo', dept: 'Cardiology', spec: 'Cardiology Specialist', room: '204', fee: 400, avg: 9, start: '09:00', end: '13:00', password: 'Doctor12345' },
  { name: 'Dr. Ariful Islam', email: 'ariful@mediq.demo', dept: 'Cardiology', spec: 'Cardiology Specialist', room: '206', fee: 500, avg: 10, start: '16:00', end: '20:00', password: 'Doctor12345' },
  { name: 'Dr. Nusrat Jahan', email: 'nusrat@mediq.demo', dept: 'Medicine', spec: 'Medicine Specialist', room: '112', fee: 300, avg: 10, start: '10:00', end: '14:00', password: 'Doctor12345' },
  { name: 'Dr. Tanvir Ahmed', email: 'tanvir@mediq.demo', dept: 'Pediatrics', spec: 'Child Specialist', room: '118', fee: 350, avg: 10, start: '09:00', end: '12:00', password: 'Doctor12345' },
];

async function upsertUser(u, role, facilityId) {
  const hash = await bcrypt.hash(u.password, 12);
  return prisma.users.upsert({
    where: { email: u.email },
    update: { full_name: u.name, phone: u.phone || null, role, facility_id: facilityId, is_active: true },
    create: {
      full_name: u.name,
      email: u.email,
      phone: u.phone || null,
      password_hash: hash,
      role,
      facility_id: facilityId,
    },
  });
}

async function main() {
  let facility = await prisma.facilities.findFirst({
    where: { name: 'Rajshahi Medical College Hospital' },
  });
  if (!facility) {
    facility = await prisma.facilities.create({
      data: { name: 'Rajshahi Medical College Hospital', address: 'Rajshahi' },
    });
  }

  const deptByName = {};
  for (const name of ['Cardiology', 'Medicine', 'Pediatrics']) {
    deptByName[name] = await prisma.departments.upsert({
      where: { name },
      update: { facility_id: facility.id },
      create: { name, facility_id: facility.id, description: `${name} department` },
    });
  }

  const patient = await upsertUser(DEMO.patient, 'patient', facility.id);
  await upsertUser(DEMO.receptionist, 'receptionist', facility.id);
  await upsertUser(DEMO.admin, 'admin', facility.id);

  for (const d of DOCTORS) {
    const user = await upsertUser(
      { name: d.name, email: d.email, phone: null, password: d.password },
      'doctor',
      facility.id
    );
    const doctor = await prisma.doctors.upsert({
      where: { user_id: user.id },
      update: {
        department_id: deptByName[d.dept].id,
        specialization: d.spec,
        room_no: d.room,
        fee: d.fee,
        avg_consultation_minutes: d.avg,
        status: 'available',
        facility_id: facility.id,
      },
      create: {
        user_id: user.id,
        department_id: deptByName[d.dept].id,
        specialization: d.spec,
        room_no: d.room,
        fee: d.fee,
        avg_consultation_minutes: d.avg,
        status: 'available',
        facility_id: facility.id,
      },
    });
    // Schedule: prottek din (0=Sunday ... 6=Saturday), demo-r jonno sob din
    await prisma.doctor_schedules.deleteMany({ where: { doctor_id: doctor.id } });
    for (let day = 0; day <= 6; day++) {
      await prisma.doctor_schedules.create({
        data: {
          doctor_id: doctor.id,
          day_of_week: day,
          start_time: new Date(`1970-01-01T${d.start}:00.000Z`),
          end_time: new Date(`1970-01-01T${d.end}:00.000Z`),
          max_patients: 30,
        },
      });
    }
    console.log(`Doctor ready: ${d.name} (id=${doctor.id}, room ${d.room}, fee ${d.fee})`);
  }

  console.log('Seed complete.');
  console.log(`Patient:      ${DEMO.patient.email} / ${DEMO.patient.password} (id=${patient.id})`);
  console.log(`Doctor:       farhana@mediq.demo / Doctor12345`);
  console.log(`Receptionist: ${DEMO.receptionist.email} / ${DEMO.receptionist.password}`);
  console.log(`Admin:        ${DEMO.admin.email} / ${DEMO.admin.password}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
