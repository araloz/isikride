CREATE TABLE bookings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id         UUID         NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  passenger_id    UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seats_requested INT          NOT NULL DEFAULT 1 CHECK (seats_requested BETWEEN 1 AND 7),
  status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'confirmed', 'rejected', 'timeout_cancelled', 'cancelled_by_user')),
  pickup_point    VARCHAR(100),
  passenger_notes TEXT,
  requested_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ  NOT NULL,
  responded_at    TIMESTAMPTZ
);

-- Aynı yolcu aynı yolculukta aynı anda en fazla 1 "canlı" (bekleyen/onaylı) isteğe sahip olabilir.
CREATE UNIQUE INDEX bookings_one_active_per_passenger
  ON bookings (ride_id, passenger_id)
  WHERE status IN ('pending', 'confirmed');

-- Timeout worker'ın "süresi dolmuş bekleyen istekler" aramasını hızlandırır.
CREATE INDEX bookings_pending_expires_idx
  ON bookings (expires_at)
  WHERE status = 'pending';