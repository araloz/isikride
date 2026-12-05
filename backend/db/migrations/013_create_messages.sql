-- Sohbet: her koltuk isteği (booking), sürücü ile o yolcu arasında birebir bir sohbettir.
CREATE TABLE messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID          NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  sender_id  UUID          REFERENCES users(id) ON DELETE SET NULL,  -- gönderen silinse de mesaj kalsın
  body       VARCHAR(1000) NOT NULL CHECK (length(trim(body)) > 0),  -- boş mesaj olamaz
  created_at TIMESTAMPTZ   NOT NULL DEFAULT now(),
  read_at    TIMESTAMPTZ                                             -- karşı taraf okuduğunda dolar
);

-- Bir sohbetin mesajlarını zamana göre getirmek için.
CREATE INDEX messages_booking_time_idx ON messages (booking_id, created_at);
-- "Okunmamış mesaj sayısı" hızlı hesaplansın.
CREATE INDEX messages_unread_idx ON messages (booking_id) WHERE read_at IS NULL;
