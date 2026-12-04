-- E-postayla gönderilen tek kullanımlık kodlar: e-posta doğrulama ve (22b'de) şifre sıfırlama.
-- Kodun KENDİSİ değil, SHA-256 özeti saklanır: veritabanı sızsa bile kodlar kullanılamaz.
CREATE TABLE email_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose    VARCHAR(20) NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash CHAR(64)    NOT NULL UNIQUE,   -- SHA-256 özeti, 64 onaltılık karakter
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,                   -- kullanıldıysa (ya da geçersiz kılındıysa) dolu
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX email_tokens_user_purpose_idx ON email_tokens (user_id, purpose, created_at DESC);