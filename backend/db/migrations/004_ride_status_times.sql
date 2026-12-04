-- Yolculuğun ne zaman başladığı / bittiği / iptal edildiği (admin paneli ve canlı takip için).
ALTER TABLE rides
  ADD COLUMN started_at   TIMESTAMPTZ,
  ADD COLUMN finished_at  TIMESTAMPTZ,
  ADD COLUMN cancelled_at TIMESTAMPTZ;

-- Sürücü yolculuğu iptal edince yolcuların istekleri bu yeni durumu alır.
ALTER TABLE bookings DROP CONSTRAINT bookings_status_check;
ALTER TABLE bookings ADD CONSTRAINT bookings_status_check
  CHECK (status IN ('pending', 'confirmed', 'rejected', 'timeout_cancelled', 'cancelled_by_user', 'ride_cancelled'));