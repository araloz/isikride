import { apiFetch } from "./client.js";

const num = (value) => (value === null || value === undefined ? null : Number(value));

// Backend konumları 5 saniyeden sık kabul etmiyor (LOCATION_TOO_FREQUENT).
export const LOCATION_SEND_INTERVAL_MS = 6000;
// Konumlar WebSocket'ten anında geliyor; bu sadece yedek yoklama (kopan bağlantı, "sinyal yok").
export const TRACKING_POLL_INTERVAL_MS = 30000;

// Sürücü: anlık konumu gönder (sadece yolculuk "in_progress" iken).
export async function sendLocation(rideId, { lat, lng, speedKmh, accuracyM }) {
  const body = { lat, lng };
  if (Number.isFinite(speedKmh)) body.speedKmh = Math.max(0, speedKmh);
  if (Number.isFinite(accuracyM)) body.accuracyM = Math.max(0, accuracyM);
  return apiFetch(`/tracking/${encodeURIComponent(rideId)}/location`, { method: "POST", body });
}

// Sürücü, onaylı yolcular ve admin: rota, gidilen iz, varış tahmini, uyarılar
export async function getTracking(rideId) {
  const data = await apiFetch(`/tracking/${encodeURIComponent(rideId)}`);
  const r = data.ride;
  return {
    status: r.status,
    // Backend [lng, lat] sırasıyla tutuyor → Leaflet için [lat, lng]
    route: Array.isArray(r.route_geometry) ? r.route_geometry.map(([lng, lat]) => [lat, lng]) : [],
    routeDistanceM: num(r.route_distance_m),
    lastPosition:
      r.last_lat !== null && r.last_lat !== undefined ? [Number(r.last_lat), Number(r.last_lng)] : null,
    lastLocationAt: r.last_location_at ?? null,
    remainingDistanceM: num(r.remaining_distance_m),
    etaAt: r.eta_at ?? null,
    alerts: r.alerts || [],
    trail: (data.trail || []).map((p) => [Number(p.latitude), Number(p.longitude)])
  };
}
