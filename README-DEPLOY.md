# MediQ Backend — Neon + Render Deploy Guide

Stack: Node.js + Express (TypeScript) + PostgreSQL (Neon) + Prisma + Socket.IO.
Base URL deploy-er por: `https://<tomar-service>.onrender.com/api/v1`
Health check: `GET /health` ar `GET /health/db`

## Step 1: Neon database (free)
1. neon.tech-e giye account kholo (GitHub/Google diye).
2. **Create project** → naam `mediq`, region Singapore (kache) select koro.
3. Project khulle **Connection string** dekhabe. **Pooled connection** select kore copy koro.
   Format: `postgresql://user:pass@ep-xxxx-pooler.../neondb?sslmode=require`
4. Ei string-tai `DATABASE_URL`. Karo sathe share koro na.

## Step 2: Database table + demo data (ekbar)
Nijer laptop-e (Node.js thakle) ei folder theke:
```
npm install
```
`.env` file baniye Neon-er `DATABASE_URL` bosao (`.env.example` dekho), tarpor:
```
npx prisma db push
npm run db:seed
```
- `db push` = schema onujayi sob table banay.
- `db:seed` = Rajshahi Medical College Hospital, Cardiology/Medicine/Pediatrics,
  4 doctor (Dr. Farhana Rahman room 204 fee 400 soho), demo patient/receptionist/admin.
- Seed bar bar chalano jay, duplicate hobe na.

Demo login:
| Role | Email | Password |
|---|---|---|
| Patient | patient@mediq.demo | Patient12345 |
| Doctor | farhana@mediq.demo | Doctor12345 |
| Receptionist | reception@mediq.demo | Recep12345 |
| Admin | admin@mediq.demo | Admin12345 |

## Step 3: Render web service (free)
1. Code GitHub repo-te push koro (ei folder-tai repo root hobe).
2. render.com-e account kholo → **New → Web Service** → GitHub repo select.
3. Settings:
   - **Runtime:** Node
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
4. **Environment Variables** add koro:
   - `DATABASE_URL` = Neon pooled connection string
   - `JWT_ACCESS_SECRET` = lomba random lekha (nije banao)
   - `JWT_REFRESH_SECRET` = arekta lomba random lekha
   - `JWT_ACCESS_TTL` = `1d`
   - `CORS_ORIGIN` = `*`
   - `ENABLE_JOBS` = `false`
   - `PORT` dio na — Render nije dey, code `process.env.PORT` pore.
5. **Create Web Service** → deploy shesh hole URL paba:
   `https://mediq-backend.onrender.com` (naam onujayi)
6. Browser-e kholo: `https://<url>/health` → `{"data":{"status":"ok",...}}`
   ar `https://<url>/api/v1/doctors` → doctor list ashle backend live.

Note: Free tier-e service ghumiye jay; prothom request-e 30-50 second lagte pare.
Demo-r age ekbar `/health` khule jagiye nio.

## Step 4: Frontend connect
Flutter app-e base URL bosao: `https://<url>/api/v1`
Login-er por header: `Authorization: Bearer <token>`
Socket.IO: eki host-e connect, `auth: { token }`; staff `doctor:subscribe` event-e
doctorId pathale `queue:updated` live update pabe; patient nijer room-e `queue:me` pabe.

## Main endpoints
```
GET  /health, /health/db
POST /api/v1/auth/register {name,email,phone,password}
POST /api/v1/auth/login {email,password} -> data.token, data.user
GET  /api/v1/auth/me
GET  /api/v1/departments
GET  /api/v1/doctors?departmentId=1&search=Farhana
GET  /api/v1/doctors/:id
POST /api/v1/appointments {doctorId,date,time,reason}   (patient)
GET  /api/v1/appointments/me                            (patient)
PATCH /api/v1/appointments/:id/cancel
PATCH /api/v1/appointments/:id/reschedule {scheduledAt} (receptionist)
POST /api/v1/appointments/:id/check-in                  (receptionist)
GET  /api/v1/queue/me                                   (patient, live status)
POST /api/v1/walk-ins {doctorId,patientName,phone}      (receptionist)
POST /api/v1/queue/:tokenId/skip|recall|restore|emergency {reason?}
GET  /api/v1/doctors/me/queue                           (doctor)
POST /api/v1/doctors/me/next                            (doctor)
POST /api/v1/consultations/:tokenId/start|end           (doctor)
PUT  /api/v1/doctors/me/status {status:AVAILABLE|BREAK|OFFLINE}
POST /api/v1/doctors/me/delay {minutes}
GET  /api/v1/receptionist/queue                         (receptionist)
```

## Local run (laptop backup)
```
npm install
# .env baniye local Postgres-er DATABASE_URL bosao
npx prisma db push
npm run db:seed
npm run dev        # http://localhost:4000
```
