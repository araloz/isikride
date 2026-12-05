import { apiFetch } from "./client.js";

// Canlı takip (S08 / admin canlı izleme). Backend snake_case döndürüyor;
// uygulamanın geri kalanı bu camelCase biçimi görür.

const toNumberOrNull = (value) => (value === null || value === undefined ? null : Number(value));

// Bir yolculuğun takip bilgisi (rota çizgisi, son konum, varış tahmini, uyarılar).
export function normalizeTrackedRide(raw) {
  return {
    id: raw.id,
    driverId: raw.driver_id,
    status: raw.status,
    originName: raw.origin_name,
    originLat: toNumberOrNull(raw.origin_lat),
    originLng: toNumberOrNull(raw.origin_lng),
    destinationName: raw.destination_name,
    destinationLat: toNumberOrNull(raw.dest_lat),
    destinationLng: toNumberOrNull(raw.dest_lng),
    departureTime: raw.departure_time,
    startedAt: raw.started_at ?? null,
    finishedAt: raw.finished_at ?? null,
    // GeoJSON [boylam, enlem] → Leaflet [enlem, boylam]
    route: (raw.route_geometry || []).map(([lng, lat]) => [lat, lng]),
    routeDistanceM: toNumberOrNull(raw.route_distance_m),
    lastLat: toNumberOrNull(raw.last_lat),
    lastLng: toNumberOrNull(raw.last_lng),
    lastLocationAt: raw.last_location_at ?? null,
    remainingDistanceM: toNumberOrNull(raw.remaining_distance_m),
    etaAt: raw.eta_at ?? null,
    alerts: raw.alerts || []
  };
}

// GET /api/tracking/:id → { ride, trail }
export async function getTracking(rideId) {
  const data = await apiFetch(`/tracking/${encodeURIComponent(rideId)}`);
  return {
    ride: normalizeTrackedRide(data.ride),
    trail: data.trail.map((point) => ({
      lat: Number(point.latitude),
      lng: Number(point.longitude),
      at: point.recorded_at
    }))
  };
}

// Sürücü: anlık konumunu gönderir.
export async function sendLocation(rideId, { lat, lng, speedKmh, accuracyM }) {
  return apiFetch(`/tracking/${encodeURIComponent(rideId)}/location`, {
    method: "POST",
    body: { lat, lng, speedKmh, accuracyM }
  });
}

// Admin: yoldaki bütün yolculuklar.
export async function getLiveRides() {
  const data = await apiFetch("/tracking/live");
  return data.rides.map((raw) => ({
    id: raw.id,
    originName: raw.origin_name,
    destinationName: raw.destination_name,
    startedAt: raw.started_at,
    lastLat: toNumberOrNull(raw.last_lat),
    lastLng: toNumberOrNull(raw.last_lng),
    lastLocationAt: raw.last_location_at ?? null,
    remainingDistanceM: toNumberOrNull(raw.remaining_distance_m),
    etaAt: raw.eta_at ?? null,
    driverName: raw.driver_name,
    driverPhone: raw.driver_phone ?? null,
    car: [raw.car_color, raw.car_model].filter(Boolean).join(" "),
    carPlate: raw.car_plate ?? null,
    passengerCount: raw.passenger_count,
    alerts: raw.alerts || []
  }));
}
