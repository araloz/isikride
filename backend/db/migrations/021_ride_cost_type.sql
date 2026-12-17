-- İlanın ücret durumu (uygulama içi ödeme YOK; ödeme elden yapılır):
--   free → ücretsiz
--   paid → ücretli: yolcular benzin + otoban/köprü masrafına ortak olur
-- Eski ilanlar ücretsiz sayılır (şimdiye kadar ekranda hep "Ücretsiz" yazıyordu).
ALTER TABLE rides ADD COLUMN cost_type TEXT NOT NULL DEFAULT 'free'
  CHECK (cost_type IN ('free', 'paid'));
