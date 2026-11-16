CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id      VARCHAR(20)  NOT NULL UNIQUE,
  email           VARCHAR(100) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  full_name       VARCHAR(100) NOT NULL,
  phone_number    VARCHAR(20),
  role            VARCHAR(10)  NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  email_verified  BOOLEAN      NOT NULL DEFAULT false,
  driver_verified BOOLEAN      NOT NULL DEFAULT false,
  avg_rating      NUMERIC(3,2),
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);