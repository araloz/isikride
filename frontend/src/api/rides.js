import { apiFetch, toQuery } from "./client.js";
import { normalizeBooking } from "./bookings.js";

const num = (value) => (value === null || value === undefined ? null : Number(value));

// Backend snake_case döndürüyor (origin_name, dest_lat...).
// Uygulamanın geri kalanı hep bu camelCase biçimi görür.
export function normalizeRide(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    driverId: raw.driver_id,
    driverName: raw.driver_name ?? "",
    driverRating: num(raw.driver_rating),
    // Araç bilgisi sadece detayda gelir. Plaka; sürücü, onaylı yolcu ve admin dışında null.
    driverCarModel: raw.driver_car_model ?? "",
    driverCarColor: raw.driver_car_color ?? "",
    driverCarPlate: raw.driver_car_plate ?? "",
    originName: raw.origin_name,
    originLat: num(raw.origin_lat),
    originLng: num(raw.origin_lng),
    destinationName: raw.destination_name,
    destinationLat: num(raw.dest_lat),
    destinationLng: num(raw.dest_lng),
    departureTime: raw.departure_time,
    totalSeats: Number(raw.total_seats),
    availableSeats: Number(raw.available_seats),
    status: raw.status,
    notes: raw.notes ?? "",
    // İlan verirken işaretlenen seçenekler: ["large_items", "no_smoking", ...]
    options: raw.options ?? [],
    // Ücret: "free" | "paid" (benzin + otoban/köprü, elden ödenir)
    costType: raw.cost_type ?? "free",
    createdAt: raw.created_at ?? null,
    startedAt: raw.started_at ?? null,
    finishedAt: raw.finished_at ?? null,
    // Aramada konum verilince: aranan yere uzaklık (km)
    fromDistanceKm: num(raw.from_distance_km),
    toDistanceKm: num(raw.to_distance_km),
    // Liste cevabında durak yok; sadece detayda gelir.
    stops: (raw.stops || []).map((stop) => ({
      order: stop.stop_order,
      name: stop.stop_name,
      lat: Number(stop.latitude),
      lng: Number(stop.longitude)
    })),
    // Sadece GET /rides/mine cevabında: bu ilana gelen koltuk istekleri
    bookings: raw.bookings ? raw.bookings.map(normalizeBooking) : null
  };
}

// GET /api/rides — yaklaşan, koltuk isteyebileceğin ilanlar.
// filters: { fromLat, fromLng, toLat, toLng, radiusKm, date (YYYY-MM-DD),
//            timeFrom, timeTo (HH:MM), seats, minRating, options ("a,b"), cost ("free"|"paid"), sort, limit, offset }
// → { rides, hasMore }
export async function searchRides(filters = {}) {
  const data = await apiFetch(`/rides${toQuery(filters)}`);
  return { rides: data.rides.map(normalizeRide), hasMore: Boolean(data.page?.hasMore) };
}

// Ana sayfa vb. için ilk sayfa (en fazla 50 ilan)
export async function listRides() {
  const { rides } = await searchRides({ limit: 50 });
  return rides;
}

// GET /api/rides/mine — sürücü olarak TÜM ilanlarım (geçmiş dahil) + gelen istekler
export async function listMyRides() {
  const data = await apiFetch("/rides/mine");
  return data.rides.map(normalizeRide);
}

export async function getRide(id) {
  const data = await apiFetch(`/rides/${encodeURIComponent(id)}`);
  return normalizeRide(data.ride);
}

// ride: { originName, originLat, ..., departureTime, totalSeats, notes, stops, options, costType }
export async function createRide(ride) {
  const data = await apiFetch("/rides", { method: "POST", body: ride });
  return normalizeRide(data.ride);
}

// Backend rotayı [lng, lat] sırasıyla tutuyor → Leaflet için [lat, lng]
function toLatLngLine(geometry) {
  return Array.isArray(geometry) ? geometry.map(([lng, lat]) => [lat, lng]) : [];
}

// GET /api/rides/:id/route — ilanın planlanan YOL rotası (yolculuk başlamadan önce de).
// → { line: [[lat, lng], ...], distanceM, durationS, source: "osrm" | "estimate" }
export async function getRideRoute(id) {
  const data = await apiFetch(`/rides/${encodeURIComponent(id)}/route`);
  return { ...data.route, line: toLatLngLine(data.route.geometry) };
}

// POST /api/rides/route-preview — ilan verirken önizleme için yol rotası (kaydedilmez).
// points: [{ lat, lng }, ...] sırayla kalkış → duraklar → varış
export async function previewRoute(points) {
  const data = await apiFetch("/rides/route-preview", {
    method: "POST",
    body: { points: points.map((p) => ({ lat: p.lat, lng: p.lng })) }
  });
  return { ...data.route, line: toLatLngLine(data.route.geometry) };
}

// Sürücü: yolculuğu başlat (kalkışın ±10 dk'sı içinde) / bitir / iptal et.
// action: "start" | "finish" | "cancel"  → { message, affectedBookings }
export async function changeRideStatus(id, action) {
  const data = await apiFetch(`/rides/${encodeURIComponent(id)}/${action}`, { method: "POST" });
  return { message: data.message, affectedBookings: Number(data.affectedBookings ?? 0) };
}
