-- Kullanıcı askıya alma (admin işlemi).
ALTER TABLE users
  ADD COLUMN suspended_at      TIMESTAMPTZ,
  ADD COLUMN suspension_reason VARCHAR(200);

-- Güvenlik bildirimleri / şikâyetler (Mockup S11 "Report a safety issue", S12 "Flagged trips").
CREATE TABLE flags (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id      UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ride_id          UUID         REFERENCES rides(id) ON DELETE SET NULL,
  reported_user_id UUID         REFERENCES users(id) ON DELETE CASCADE,
  reason           VARCHAR(30)  NOT NULL
                   CHECK (reason IN ('unsafe_driving', 'no_show', 'harassment', 'fake_profile', 'other')),
  description      VARCHAR(500),
  status           VARCHAR(20)  NOT NULL DEFAULT 'open'
                   CHECK (status IN ('open', 'resolved', 'dismissed')),
  admin_note       VARCHAR(300),
  resolved_by      UUID         REFERENCES users(id) ON DELETE SET NULL,
  resolved_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- Bir şikâyet ya bir yolculuk ya da bir kişi hakkında olmalı (ikisi de olabilir).
  CHECK (ride_id IS NOT NULL OR reported_user_id IS NOT NULL)
);

CREATE INDEX flags_status_idx ON flags (status, created_at DESC);