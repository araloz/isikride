-- Profil bilgileri: kısa tanıtım, yolculuk tercihleri ve araç bilgisi.
-- (phone_number zaten 001'de vardı.)
ALTER TABLE users
  ADD COLUMN bio         VARCHAR(300),
  ADD COLUMN preferences TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN car_model   VARCHAR(50),
  ADD COLUMN car_color   VARCHAR(30),
  ADD COLUMN car_plate   VARCHAR(15);git add -A