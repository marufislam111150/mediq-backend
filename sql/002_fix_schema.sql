BEGIN;

-- Facility table
CREATE TABLE IF NOT EXISTS facilities (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(150) NOT NULL,
    address    TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO facilities (name)
SELECT 'Pilot Facility' WHERE NOT EXISTS (SELECT 1 FROM facilities);

-- facility_id যোগ
ALTER TABLE users        ADD COLUMN IF NOT EXISTS facility_id INT REFERENCES facilities(id);
ALTER TABLE departments  ADD COLUMN IF NOT EXISTS facility_id INT REFERENCES facilities(id);
ALTER TABLE doctors      ADD COLUMN IF NOT EXISTS facility_id INT REFERENCES facilities(id);
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS facility_id INT REFERENCES facilities(id);
ALTER TABLE tokens       ADD COLUMN IF NOT EXISTS facility_id INT REFERENCES facilities(id);

-- পুরনো data কে pilot facility তে বসাও
UPDATE users        SET facility_id = (SELECT MIN(id) FROM facilities) WHERE facility_id IS NULL;
UPDATE departments  SET facility_id = (SELECT MIN(id) FROM facilities) WHERE facility_id IS NULL;
UPDATE doctors      SET facility_id = (SELECT MIN(id) FROM facilities) WHERE facility_id IS NULL;
UPDATE appointments SET facility_id = (SELECT MIN(id) FROM facilities) WHERE facility_id IS NULL;
UPDATE tokens       SET facility_id = (SELECT MIN(id) FROM facilities) WHERE facility_id IS NULL;

-- Walk-in patient এর জন্য
ALTER TABLE tokens ALTER COLUMN patient_id DROP NOT NULL;
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS patient_name  VARCHAR(100);
ALTER TABLE tokens ADD COLUMN IF NOT EXISTS patient_phone VARCHAR(20);

-- patient_id বা patient_name এর একটা অবশ্যই থাকতে হবে
ALTER TABLE tokens DROP CONSTRAINT IF EXISTS tokens_patient_check;
ALTER TABLE tokens ADD CONSTRAINT tokens_patient_check
    CHECK (patient_id IS NOT NULL OR patient_name IS NOT NULL);

-- Timezone সহ timestamp (Dhaka time ধরে নেওয়া হয়েছে)
ALTER TABLE users        ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at AT TIME ZONE 'Asia/Dhaka';
ALTER TABLE departments  ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at AT TIME ZONE 'Asia/Dhaka';
ALTER TABLE appointments ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at AT TIME ZONE 'Asia/Dhaka';
ALTER TABLE notifications ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at AT TIME ZONE 'Asia/Dhaka';
ALTER TABLE delay_logs   ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at AT TIME ZONE 'Asia/Dhaka';
ALTER TABLE tokens       ALTER COLUMN check_in_time TYPE TIMESTAMPTZ USING check_in_time AT TIME ZONE 'Asia/Dhaka';
ALTER TABLE tokens       ALTER COLUMN call_time     TYPE TIMESTAMPTZ USING call_time AT TIME ZONE 'Asia/Dhaka';
ALTER TABLE tokens       ALTER COLUMN finish_time   TYPE TIMESTAMPTZ USING finish_time AT TIME ZONE 'Asia/Dhaka';

-- Audit log (manual queue change এর record)
CREATE TABLE IF NOT EXISTS audit_logs (
    id          SERIAL PRIMARY KEY,
    facility_id INT REFERENCES facilities(id),
    actor_id    INT REFERENCES users(id),
    action      VARCHAR(50) NOT NULL,
    token_id    INT REFERENCES tokens(id) ON DELETE SET NULL,
    old_status  VARCHAR(20),
    new_status  VARCHAR(20),
    created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_facility   ON users (facility_id);
CREATE INDEX IF NOT EXISTS idx_tokens_facility  ON tokens (facility_id);
CREATE INDEX IF NOT EXISTS idx_audit_token      ON audit_logs (token_id);

COMMIT;