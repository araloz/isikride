-- Eğitim görevlilerinin (@isikun.edu.tr) öğrenci numarası yok: bu hesaplarda student_id boş (NULL) kalır.
-- UNIQUE kısıtı kalır; PostgreSQL'de birden fazla NULL birbirine "eşit" sayılmadığı için sorun olmaz.
ALTER TABLE users ALTER COLUMN student_id DROP NOT NULL;
ALTER TABLE pending_registrations ALTER COLUMN student_id DROP NOT NULL;
