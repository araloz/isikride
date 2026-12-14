-- Profil şikâyeti için yeni sebep: "Uygunsuz profil" (hakaret içeren isim, biyografi vb.).
-- Yolculuk olmadan, sadece profilden yapılan şikâyetlerde bu ve "Sahte profil" seçilebilir
-- (kural routes/flags.js'te). Eski kayıtlar değişmez.
ALTER TABLE flags DROP CONSTRAINT IF EXISTS flags_reason_check;
ALTER TABLE flags ADD CONSTRAINT flags_reason_check
  CHECK (reason IN ('unsafe_driving', 'no_show', 'harassment', 'fake_profile', 'inappropriate_profile', 'other'));
