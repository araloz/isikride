import { Router } from "express";
import { pool } from "../db.js";
import { logAction } from "../utils/audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import {
  ETA_REFRESH_MS,
  LOCATION_MIN_INTERVAL_MS,
  LONG_STOP_MINUTES,
  LONG_STOP_RADIUS_M,
  OFF_ROUTE_THRESHOLD_M,
  UUID_REGEX,
  SIGNAL_LOST_SECONDS,
  TRAIL_MAX_POINTS,
} from "../utils/constants.js";
import { haversineMeters, locateOnRoute } from "../utils/geo.js";
import { getRoute } from "../services/routing.js";
import { broadcastRideEvent } from "../realtime/socket.js";

const router = Router();

router.use(requireAuth);

// Yolculuğun planlanan rotasını (kalkış → duraklar → varış) OSRM'den çeker ve kaydeder.
async function savePlannedRoute(ride) {
  const stopsResult = await pool.query(
    "SELECT latitude, longitude FROM route_waypoints WHERE ride_id = $1 ORDER BY stop_order",
    [ride.id],
  );
  const points = [
    { lat: ride.origin_lat, lng: ride.origin_lng },
    ...stopsResult.rows.map((s) => ({ lat: s.latitude, lng: s.longitude })),
    { lat: ride.dest_lat, lng: ride.dest_lng },
  ];

  const route = await getRoute(points);
  await pool.query(
    `UPDATE rides
     SET route_geometry = $2, route_distance_m = $3, route_duration_s = $4, route_source = $5
     WHERE id = $1`,
    [ride.id, JSON.stringify(route.geometry), route.distanceM, route.durationS, route.source],
  );
  return route;
}

// Son LONG_STOP_MINUTES dakikadır araç LONG_STOP_RADIUS_M metre içinde mi?
async function isLongStopped(rideId, current) {
  const recent = await pool.query(
    `SELECT latitude, longitude FROM ride_locations
     WHERE ride_id = $1 AND recorded_at >= now() - make_interval(mins => $2)`,
    [rideId, LONG_STOP_MINUTES],
  );
  // O süreden daha eski bir konum da olmalı; yoksa takip henüz yeni başlamıştır.
  const older = await pool.query(
    `SELECT 1 FROM ride_locations
     WHERE ride_id = $1 AND recorded_at < now() - make_interval(mins => $2)
     LIMIT 1`,
    [rideId, LONG_STOP_MINUTES],
  );
  if (older.rowCount === 0) return false;

  return recent.rows.every(
    (row) => haversineMeters(current, { lat: row.latitude, lng: row.longitude }) <= LONG_STOP_RADIUS_M,
  );
}

// POST /api/tracking/:rideId/location → sürücü anlık konumunu gönderir
// body: { lat, lng, speedKmh?, accuracyM? }
router.post("/:rideId/location", async (req, res) => {
  const { rideId } = req.params;
  const { lat, lng } = req.body;
  // Tarayıcılar hız/hassasiyeti bilmiyorsa null verir: "gönderilmemiş" sayıyoruz.
  const speedKmh = req.body.speedKmh ?? undefined;
  const rawAccuracyM = req.body.accuracyM ?? undefined;

  if (!UUID_REGEX.test(rideId)) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }
  if (typeof lat !== "number" || lat < -90 || lat > 90 || typeof lng !== "number" || lng < -180 || lng > 180) {
    return res.status(400).json({ error: "Konum geçersiz." });
  }
  if (speedKmh !== undefined && (typeof speedKmh !== "number" || speedKmh < 0 || speedKmh > 300)) {
    return res.status(400).json({ error: "Hız geçersiz." });
  }
  // Telefonlar hassasiyeti küsuratlı verir (ör. 12.7 m); geçerliyse en yakın metreye yuvarla.
  if (rawAccuracyM !== undefined && (typeof rawAccuracyM !== "number" || !Number.isFinite(rawAccuracyM) || rawAccuracyM < 0 || rawAccuracyM > 10000)) {
    return res.status(400).json({ error: "Konum hassasiyeti geçersiz." });
  }
  const accuracyM = rawAccuracyM === undefined ? undefined : Math.round(rawAccuracyM);

  const rideResult = await pool.query(
    `SELECT id, driver_id, status, origin_lat, origin_lng, dest_lat, dest_lng,
            route_geometry, route_distance_m, route_duration_s,
            last_location_at, eta_updated_at, off_route, stopped_since,
            remaining_distance_m, eta_at
     FROM rides WHERE id = $1`,
    [rideId],
  );
  const ride = rideResult.rows[0];

  if (!ride) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }
  if (ride.driver_id !== req.user.id) {
    return res.status(403).json({ error: "Konumu sadece yolculuğun sürücüsü gönderebilir.", code: "NOT_RIDE_OWNER" });
  }
  if (ride.status !== "in_progress") {
    return res.status(409).json({ error: "Konum sadece yoldaki yolculuklar için gönderilebilir.", code: "RIDE_NOT_IN_PROGRESS" });
  }
  // Çok sık gönderimi engelle (429 = Too Many Requests).
  if (ride.last_location_at && Date.now() - new Date(ride.last_location_at).getTime() < LOCATION_MIN_INTERVAL_MS) {
    return res.status(429).json({ error: "Konum çok sık gönderiliyor; birkaç saniye bekle.", code: "LOCATION_TOO_FREQUENT" });
  }

  const current = { lat, lng };

  // 1) Konumu kaydet.
  await pool.query(
    `INSERT INTO ride_locations (ride_id, latitude, longitude, speed_kmh, accuracy_m)
     VALUES ($1, $2, $3, $4, $5)`,
    [rideId, lat, lng, speedKmh === undefined ? null : Math.round(speedKmh * 10) / 10, accuracyM ?? null],
  );

  // 2) İlk konumda planlanan rotayı çek.
  let geometry = ride.route_geometry;
  let routeDistanceM = ride.route_distance_m;
  let routeDurationS = ride.route_duration_s;
  if (!geometry) {
    const planned = await savePlannedRoute(ride);
    geometry = planned.geometry;
    routeDistanceM = planned.distanceM;
    routeDurationS = planned.durationS;
  }

  // 3) Araç rotanın neresinde? (rotaya uzaklık + rota boyunca kalan yol)
  const position = locateOnRoute(current, geometry);
  const distanceFromRoute = Math.round(position.distanceFromRoute);
  const offRoute = distanceFromRoute > OFF_ROUTE_THRESHOLD_M;

  // 4) Uzun süre durma.
  const stopped = await isLongStopped(rideId, current);
  let stoppedSince = null;
  if (stopped) {
    stoppedSince = ride.stopped_since ?? new Date(Date.now() - LONG_STOP_MINUTES * 60 * 1000);
  }

  // 5) Kalan mesafe ve tahmini varış.
  let remainingDistanceM = ride.remaining_distance_m;
  let etaAt = ride.eta_at;
  let etaUpdatedAt = ride.eta_updated_at;
  let etaSource = null;
  if (!offRoute) {
    // Rotada: kayıtlı rota boyunca kalan yol, planlanan ortalama hızla. Her konumda taze,
    // dış servise gitmeden hesaplanır.
    const secondsPerMeter = routeDistanceM > 0 ? routeDurationS / routeDistanceM : 0;
    remainingDistanceM = Math.round(position.remainingM);
    etaAt = new Date(Date.now() + remainingDistanceM * secondsPerMeter * 1000);
    etaUpdatedAt = new Date();
    etaSource = "route";
  } else {
    // Rota dışında: planlanan rota geçersiz; OSRM'e sor. Rotadan YENİ çıktıysa hemen,
    // sonra OSRM'i yormamak için en fazla ETA_REFRESH_MS'de bir.
    const justLeftRoute = !ride.off_route;
    const stale = !ride.eta_updated_at || Date.now() - new Date(ride.eta_updated_at).getTime() >= ETA_REFRESH_MS;
    if (justLeftRoute || stale) {
      const remaining = await getRoute([current, { lat: ride.dest_lat, lng: ride.dest_lng }]);
      remainingDistanceM = remaining.distanceM;
      etaAt = new Date(Date.now() + remaining.durationS * 1000);
      etaUpdatedAt = new Date();
      etaSource = remaining.source;
    }
  }

  await pool.query(
    `UPDATE rides
     SET last_lat = $2, last_lng = $3, last_location_at = now(),
         off_route = $4, stopped_since = $5,
         remaining_distance_m = $6, eta_at = $7, eta_updated_at = $8
     WHERE id = $1`,
    [rideId, lat, lng, offRoute, stoppedSince, remainingDistanceM, etaAt, etaUpdatedAt],
  );

  // 6) Durum DEĞİŞTİĞİNDE uyarı kaydı (her konumda değil, sadece başlarken/biterken).
  if (offRoute && !ride.off_route) {
    await logAction(pool, { action: "ride.off_route", details: { rideId, distanceFromRoute } });
  }
  if (!offRoute && ride.off_route) {
    await logAction(pool, { action: "ride.back_on_route", details: { rideId } });
  }
  if (stopped && !ride.stopped_since) {
    await logAction(pool, { action: "ride.long_stop", details: { rideId, lat, lng } });
  }

  // 7) Haritası açık olanlara (sürücü, onaylı yolcular, adminler) anında ilet.
  await broadcastRideEvent(rideId, "ride:location", {
    rideId,
    lat,
    lng,
    speedKmh: speedKmh ?? null,
    recordedAt: new Date().toISOString(),
    remainingDistanceM,
    etaAt,
    offRoute,
    stoppedSince,
    alerts: buildAlerts({ off_route: offRoute, stopped_since: stoppedSince, signal_lost: false }),
  });

  res.status(201).json({
    remainingDistanceM,
    etaAt,
    etaSource,
    offRoute,
    distanceFromRoute,
    stoppedSince,
  });
});

// Bir yolculuğun uyarılarını tek listede toplar: ["off_route", "long_stop", "signal_lost"]
function buildAlerts(ride) {
  const alerts = [];
  if (ride.off_route) alerts.push("off_route");
  if (ride.stopped_since) alerts.push("long_stop");
  if (ride.signal_lost) alerts.push("signal_lost");
  return alerts;
}

// GET /api/tracking/live → (admin) yoldaki bütün yolculuklar, son durumlarıyla
// DİKKAT: "/:rideId" adresinden ÖNCE tanımlı olmalı, yoksa "live" bir id sanılır.
router.get("/live", requireAdmin, async (req, res) => {
  const result = await pool.query(
    `SELECT r.id, r.origin_name, r.destination_name, r.departure_time, r.started_at,
            r.last_lat, r.last_lng, r.last_location_at,
            r.remaining_distance_m, r.eta_at, r.route_distance_m, r.route_source,
            r.off_route, r.stopped_since,
            u.full_name AS driver_name, u.phone_number AS driver_phone,
            u.car_model, u.car_color, u.car_plate,
            (SELECT count(*)::int FROM bookings b
               WHERE b.ride_id = r.id AND b.status = 'confirmed') AS passenger_count,
            EXTRACT(EPOCH FROM now() - r.last_location_at)::int AS seconds_since_last_location,
            (r.last_location_at IS NULL
               OR r.last_location_at < now() - make_interval(secs => $1)) AS signal_lost
     FROM rides r
     JOIN users u ON u.id = r.driver_id
     WHERE r.status = 'in_progress'
     ORDER BY r.started_at`,
    [SIGNAL_LOST_SECONDS],
  );

  const rides = result.rows.map((ride) => ({ ...ride, alerts: buildAlerts(ride) }));
  // Uyarısı olanlar listenin başına.
  rides.sort((a, b) => b.alerts.length - a.alerts.length);

  res.json({ rides, checkedAt: new Date().toISOString() });
});

// GET /api/tracking/:rideId → bir yolculuğun rotası, gidilen iz ve varış tahmini
// Görebilenler: sürücü, onaylı yolcular, admin.
router.get("/:rideId", async (req, res) => {
  const { rideId } = req.params;
  if (!UUID_REGEX.test(rideId)) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }

  const rideResult = await pool.query(
    `SELECT id, driver_id, status, origin_name, origin_lat, origin_lng,
            destination_name, dest_lat, dest_lng, departure_time, started_at, finished_at,
            route_geometry, route_distance_m, route_duration_s, route_source,
            last_lat, last_lng, last_location_at, remaining_distance_m, eta_at,
            off_route, stopped_since,
            (last_location_at IS NULL
               OR last_location_at < now() - make_interval(secs => $2)) AS signal_lost
     FROM rides WHERE id = $1`,
    [rideId, SIGNAL_LOST_SECONDS],
  );
  const ride = rideResult.rows[0];
  if (!ride) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }

  // Yetki: konum hassas bir bilgi (KVKK) — sadece yolculukta olanlar ve admin.
  const isDriver = ride.driver_id === req.user.id;
  const isAdmin = req.user.role === "admin";
  let isPassenger = false;
  if (!isDriver && !isAdmin) {
    const confirmed = await pool.query(
      "SELECT 1 FROM bookings WHERE ride_id = $1 AND passenger_id = $2 AND status = 'confirmed'",
      [rideId, req.user.id],
    );
    isPassenger = confirmed.rowCount > 0;
  }
  if (!isDriver && !isAdmin && !isPassenger) {
    return res.status(403).json({ error: "Bu yolculuğun konumunu sadece katılımcılar görebilir.", code: "NOT_PARTICIPANT" });
  }

  // Gidilen iz: en yeni TRAIL_MAX_POINTS konumu, eskiden yeniye sıralı.
  const trailResult = await pool.query(
    `SELECT latitude, longitude, speed_kmh, recorded_at FROM (
       SELECT latitude, longitude, speed_kmh, recorded_at
       FROM ride_locations
       WHERE ride_id = $1
       ORDER BY recorded_at DESC
       LIMIT $2
     ) AS latest
     ORDER BY recorded_at`,
    [rideId, TRAIL_MAX_POINTS],
  );

  res.json({
    ride: { ...ride, alerts: ride.status === "in_progress" ? buildAlerts(ride) : [] },
    trail: trailResult.rows,
  });
});

export default router;