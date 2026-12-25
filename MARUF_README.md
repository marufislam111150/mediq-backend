# MediQ Backend

## Setup (Node.js and PostgreSQL required)
1. psql -U postgres -c "CREATE DATABASE mediq_v2;"
2. psql -U postgres -d mediq_v2 -f sql/azmir_schema.sql
3. psql -U postgres -d mediq_v2 -f sql/002_fix_schema.sql
4. Copy .env.example to .env and fill in every value (PORT=4000, own JWT secrets)
   DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/mediq_v2
5. npm install
6. npx prisma generate
7. node scripts/set-staff-password.js ayesha@test.com Recep12345
8. node scripts/set-staff-password.js rahim@test.com Doctor12345
9. npm run dev

## Base URL
Android emulator: http://10.0.2.2:4000/api/v1
Chrome: http://127.0.0.1:4000/api/v1

Header after login: Authorization: Bearer TOKEN
Success: { "data": ... }
Error: { "error": { "code", "message" } }

## Tested
POST  /auth/register  {name, email, phone, password}
POST  /auth/login  {email, password} -> data.token, data.user
GET   /auth/me
POST  /appointments  {doctorId: 1, date: "2026-12-23", time: "10:00", reason}
GET   /appointments/me
PATCH /appointments/:id/cancel
POST  /appointments/:id/check-in  (receptionist)
GET   /doctors/me/queue  (doctor)
POST  /doctors/me/next  (doctor)
POST  /consultations/:tokenId/start  (doctor)
POST  /consultations/:tokenId/end  (doctor)

## Not tested
PUT   /doctors/me/status  {status: AVAILABLE | BREAK | OFFLINE}
POST  /doctors/me/delay  {minutes: 1-120}

## Not ready
Walk-in, skip, recall, restore, emergency, facility queue, reschedule, live socket updates
