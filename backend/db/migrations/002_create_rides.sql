CREATE TABLE rides (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id        UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  origin_name      VARCHAR(100) NOT NULL,
  origin_lat       NUMERIC(9,6) NOT NULL,
  origin_lng       NUMERIC(9,6) NOT NULL,
  destination_name VARCHAR(100) NOT NULL,
  dest_lat         NUMERIC(9,6) NOT NULL,
  dest_lng         NUMERIC(9,6) NOT NULL,
  departure_time   TIMESTAMPTZ  NOT NULL,
  total_seats      INT          NOT NULL CHECK (total_seats BETWEEN 1 AND 7),
  available_seats  INT          NOT NULL CHECK (available_seats >= 0 AND available_seats <= total_seats),
  status           VARCHAR(20)  NOT NULL DEFAULT 'active'
                   CHECK (status IN ('active', 'full', 'in_progress', 'done', 'cancelled')),
  notes            TEXT,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX rides_status_departure_idx ON rides (status, departure_time);

CREATE TABLE route_waypoints (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id    UUID         NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  stop_order INT          NOT NULL,
  stop_name  VARCHAR(100) NOT NULL,
  latitude   NUMERIC(9,6) NOT NULL,
  longitude  NUMERIC(9,6) NOT NULL,
  UNIQUE (ride_id, stop_order)
);