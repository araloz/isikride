-- Denetim kaydı (SDD ER: AUDIT_LOGS): kim, ne zaman, ne yaptı.
CREATE TABLE audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID         REFERENCES users(id) ON DELETE SET NULL,  -- NULL = sistem (ör. timeout worker)
  action_type VARCHAR(50)  NOT NULL,                                  -- ör. "booking.confirmed"
  details     JSONB        NOT NULL DEFAULT '{}',                     -- işleme özel ek bilgiler
  ip_address  VARCHAR(45),                                            -- IPv6 en fazla 45 karakter
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_action_idx  ON audit_logs (action_type, created_at DESC);