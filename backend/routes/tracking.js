import { Router } from "express";
import { pool } from "../db.js";
import { logAction } from "../utils/audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  ETA_REFRESH_MS,
  LOCATION_MIN_INTERVAL_MS,
  LONG_STOP_MINUTES,
  LONG_STOP_RADIUS_M,
  OFF_ROUTE_THRESHOLD_M,
  UUID_REGEX,
} from "../utils/constants.js";
import { distanceToRouteMeters, haversineMeters } from "../utils/geo.js";
import { getRoute } from "../services/routing.js";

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
  const { lat, lng, speedKmh, accuracyM } = req.body;

  if (!UUID_REGEX.test(rideId)) {
    return res.status(404).json({ error: "Yolculuk bulunamadı." });
  }
  if (typeof lat !== "number" || lat < -90 || lat > 90 || typeof lng !== "number" || lng < -180 || lng > 180) {
    return res.status(400).json({ error: "Konum geçersiz." });
  }
  if (speedKmh !== undefined && (typeof speedKmh !== "number" || speedKmh < 0 || speedKmh > 300)) {
    return res.status(400).json({ error: "Hız geçersiz." });
  }
  if (accuracyM !== undefined && (!Number.isInteger(accuracyM) || accuracyM < 0 || accuracyM > 10000)) {
    return res.status(400).json({ error: "Konum hassasiyeti geçersiz." });
  }

  const rideResult = await pool.query(
    `SELECT id, driver_id, status, origin_lat, origin_lng, dest_lat, dest_lng,
            route_geometry, last_location_at, eta_updated_at, off_route, stopped_since,
            remaining_distance_m, eta_at
     FROM rides WHERE id = $1`,
    [rideId],
  );
  const ride = rideResult.rows[0];

  if (!ride) {
    return res.status(404).json({ error: "Yolculuk bulunamadı." });
  }
  if (ride.driver_id !== req.user.id) {
    return res.status(403).json({ error: "Konumu sadece yolculuğun sürücüsü gönderebilir." });
  }
  if (ride.status !== "in_progress") {
    return res.status(409).json({ error: "Konum sadece yoldaki yolculuklar için gönderilebilir." });
  }
  // Çok sık gönderimi engelle (429 = Too Many Requests).
  if (ride.last_location_at && Date.now() - new Date(ride.last_location_at).getTime() < LOCATION_MIN_INTERVAL_MS) {
    return res.status(429).json({ error: "Konum çok sık gönderiliyor; birkaç saniye bekle." });
  }

  const current = { lat, lng };

  // 1) Konumu kaydet.
  await pool.query(
    `INSERT INTO ride_locations (ride_id, latitude, longitude, speed_kmh, accuracy_m)
     VALUES ($1, $2, $3, $4, $5)`,
    [rideId, lat, lng, speedKmh ?? null, accuracyM ?? null],
  );

  // 2) İlk konumda planlanan rotayı çek.
  let geometry = ride.route_geometry;
  if (!geometry) {
    geometry = (await savePlannedRoute(ride)).geometry;
  }

  // 3) Rotadan sapma.
  const distanceFromRoute = Math.round(distanceToRouteMeters(current, geometry));
  const offRoute = distanceFromRoute > OFF_ROUTE_THRESHOLD_M;

  // 4) Uzun süre durma.
  const stopped = await isLongStopped(rideId, current);
  let stoppedSince = null;
  if (stopped) {
    stoppedSince = ride.stopped_since ?? new Date(Date.now() - LONG_STOP_MINUTES * 60 * 1000);
  }

  // 5) Kalan mesafe ve tahmini varış (OSRM'i yormamak için en fazla 30 sn'de bir).
  let remainingDistanceM = ride.remaining_distance_m;
  let etaAt = ride.eta_at;
  let etaUpdatedAt = ride.eta_updated_at;
  let etaSource = null;
  if (!ride.eta_updated_at || Date.now() - new Date(ride.eta_updated_at).getTime() >= ETA_REFRESH_MS) {
    const remaining = await getRoute([current, { lat: ride.dest_lat, lng: ride.dest_lng }]);
    remainingDistanceM = remaining.distanceM;
    etaAt = new Date(Date.now() + remaining.durationS * 1000);
    etaUpdatedAt = new Date();
    etaSource = remaining.source;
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

  res.status(201).json({
    remainingDistanceM,
    etaAt,
    etaSource,
    offRoute,
    distanceFromRoute,
    stoppedSince,
  });
});

export default router;