-- Yolcuyken ve sürücüyken farklı tercihler: mevcut "preferences" artık YOLCU tercihleri,
-- yeni "driver_preferences" SÜRÜCÜ tercihleri (ilan verirken seçenekleri önceden doldurmak için).
-- Mevcut kullanıcılar şimdiye kadar tek liste kullanıyordu; sürücü listesi o listeyle başlasın.
ALTER TABLE users ADD COLUMN driver_preferences TEXT[] NOT NULL DEFAULT '{}';
UPDATE users SET driver_preferences = preferences;
