-- Sistem cezası: sürücü yolculuğu kalkıştan sonraki 10 dakika içinde başlatmazsa ilan
-- otomatik iptal edilir; onaylı yolcusu varsa sürücüye 0 yıldızlık bir "ceza" değerlendirmesi yazılır
-- (workers/timeoutWorker.js). Ceza bir kişiden gelmediği için yazarı yoktur (author_id NULL).
ALTER TABLE reviews ADD COLUMN is_penalty BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE reviews ALTER COLUMN author_id DROP NOT NULL;

-- Puan normalde 1–5; sadece sistem cezası 0 olabilir.
ALTER TABLE reviews DROP CONSTRAINT reviews_rating_score_check;
ALTER TABLE reviews ADD CONSTRAINT reviews_rating_score_check
  CHECK (rating_score BETWEEN 1 AND 5 OR (is_penalty AND rating_score = 0));

-- Yazarı olmayan değerlendirme sadece sistem cezası olabilir.
ALTER TABLE reviews ADD CONSTRAINT reviews_author_or_penalty_check
  CHECK (author_id IS NOT NULL OR is_penalty);

-- Aynı yolculuk için bir sürücüye en fazla bir ceza.
CREATE UNIQUE INDEX reviews_one_penalty_per_ride ON reviews (ride_id, target_id) WHERE is_penalty;
