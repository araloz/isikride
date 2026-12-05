-- Kayıt doğrulama kodu: kullanıcı formu doldurunca hesap HEMEN açılmaz.
-- Bilgiler burada bekler, e-postaya 6 haneli kod gider; kod doğru girilince
-- users tablosuna (e-postası doğrulanmış olarak) eklenir ve bu satır silinir.
-- Kodun kendisi değil SHA-256 özeti saklanır; şifre de bcrypt özetiyle bekler.
CREATE TABLE pending_registrations (
  email         VARCHAR(100) PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  student_id    VARCHAR(20)  NOT NULL,
  password_hash TEXT         NOT NULL,
  code_hash     CHAR(64)     NOT NULL,
  attempts      INTEGER      NOT NULL DEFAULT 0,  -- yanlış kod denemesi
  expires_at    TIMESTAMPTZ  NOT NULL,
  last_sent_at  TIMESTAMPTZ,                      -- son kod gönderimi (tekrar gönder sınırı için)
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
