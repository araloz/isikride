-- Canlı takip: sürücünün gönderdiği konumlar (yolculuk "in_progress" iken ~10 sn'de bir).
-- Çok satır birikeceği için id olarak UUID yerine artan sayı (BIGSERIAL) kullanıyoruz.
CREATE TABLE ride_locations (
  id          BIGSERIAL PRIMARY KEY,
  ride_id     UUID         NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  latitude    NUMERIC(9,6) NOT NULL,
  longitude   NUMERIC(9,6) NOT NULL,
  speed_kmh   NUMERIC(5,1),
  accuracy_m  INT,
  recorded_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX ride_locations_ride_time_idx ON ride_locations (ride_id, recorded_at DESC);

-- Yolculuğun anlık takip özeti (admin listesi bunu tek sorguda okusun diye rides'ta tutuluyor).
ALTER TABLE rides
  ADD COLUMN route_geometry       JSONB,         -- planlanan rota çizgisi: [[lng, lat], ...]
  ADD COLUMN route_distance_m     INT,           -- planlanan toplam mesafe
  ADD COLUMN route_duration_s     INT,           -- planlanan toplam süre
  ADD COLUMN route_source         VARCHAR(10),   -- 'osrm' ya da 'estimate' (OSRM'e ulaşılamadıysa)
  ADD COLUMN last_lat             NUMERIC(9,6),
  ADD COLUMN last_lng             NUMERIC(9,6),
  ADD COLUMN last_location_at     TIMESTAMPTZ,
  ADD COLUMN remaining_distance_m INT,
  ADD COLUMN eta_at               TIMESTAMPTZ,   -- tahmini varış zamanı
  ADD COLUMN eta_updated_at       TIMESTAMPTZ,
  ADD COLUMN off_route            BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN stopped_since        TIMESTAMPTZ;   -- uzun süredir duruyorsa ne zamandan beri