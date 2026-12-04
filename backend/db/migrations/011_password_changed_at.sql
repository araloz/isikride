-- Şifre en son ne zaman değişti? Bundan ÖNCE verilmiş giriş kartları (JWT) geçersiz sayılır:
-- şifre sıfırlanınca, çalınmış olabilecek eski oturumlar da kapanır.
ALTER TABLE users ADD COLUMN password_changed_at TIMESTAMPTZ;
