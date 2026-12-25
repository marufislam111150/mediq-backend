# MediQ Teammate Backend Review (23 Dec 2026)

Code pore check kora hoyeche, run kora hoy nai. README-te teammate-ra
likheche konta tested, konta not ready — seta code-er sathe mile.

## Ja thik ache (real kaj)
- Stack 1 onujayi: Node.js + Express (TypeScript) + PostgreSQL + Prisma
- Auth: register/login, bcrypt password hash, JWT token, role check
  (patient / doctor / receptionist / admin)
- Appointment: booking, amar appointment list, cancel
  (ek patient ek somoy e duibar booking korte parbe na)
- Receptionist check-in: row lock diye token number, QR code value,
  estimated wait — duplicate token hobe na (database UNIQUE)
- Doctor: nijer queue, next patient call (lock soho), consultation
  start/end, status change, delay log
- Database schema: users, doctors, departments, facilities,
  appointments, tokens, notifications, delay_logs, audit_logs
- Security basic: helmet, CORS, validation (zod), password hash
  response-e jay na

## Ja ekhono fake / stub (defense-e lukano jabe na)
- queue.service.ts puro stub: patient-er live queue, walk-in,
  skip, recall, restore, emergency — sob fake data return kore,
  database-e kichu hoy na
- Facility queue ar reschedule-o stub
- Socket.IO connect hoy, kintu queue change hole kono live update
  pathano hoy na (emit nai) — "live queue" ekhono real na
- Doctor list / department list endpoint nai — frontend booking
  screen-e doctor dekhate hole eta lagbei
- Payment nai, OTP nai (email+password login, design-e OTP chilo)
- Admin panel-er kono endpoint nai
- Delay dile estimate bare na, patient-ke notification jay na
- Booking-e doctor-er schedule/max patient check nai; ek somoy e
  onek patient booking korte parbe
- Check-in-e appointment-er date aaj kina check nai; doctor queue-te
  patient-er naam asbe na (patient_name bosano hoy nai)

## Naam niye confusion
Zip-e naam MediQ, portfolio-te Medicube, proposal-e ShasthoQueue.
Defense-er age team mile ekta naam final korte hobe.

## 2nd defense (27-28 Dec) er jonno priority
1. Backend laptop-e run kore auth -> booking -> check-in -> doctor
   next/start/end flow live demo ready rakha
2. GET /doctors ar GET /departments endpoint add kora
3. queue.service-er getMyQueue real kora (patient live status)
4. Socket emit: token call hole patient-ke update pathano
5. Frontend theke ontoto login + booking + queue screen API diye
   connect kore dekhano (baki screen mock thakleo cholbe)
6. Ja stub thakbe, slide-e "next phase" bole sotti kore bola

## Sesh kotha
Teammate-der kaj thik pothei ache — core flow real, sajano-guchano
code. 50% defense-er jonno jothesto, jodi run kore demo dekhano jay.
Boro faka jayga: live queue update ar walk-in/emergency stub.
