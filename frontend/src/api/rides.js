import { apiFetch } from "./client.js";

// Backend snake_case döndürüyor (origin_name, dest_lat...).
// Uygulamanın geri kalanı hep bu camelCase biçimi görür.
export function normalizeRide(raw) {
  if (!raw) return null;
  const rating = raw.driver_rating ?? null;
  return {
    id: raw.id,
    driverId: raw.driver_id,
    driverName: raw.driver_name ?? "",
    driverRating: rating === null ? null : Number(rating),
    originName: raw.origin_name,
    originLat: Number(raw.origin_lat),
    originLng: Number(raw.origin_lng),
    destinationName: raw.destination_name,
    destinationLat: Number(raw.dest_lat),
    destinationLng: Number(raw.dest_lng),
    departureTime: raw.departure_time,
    totalSeats: Number(raw.total_seats),
    availableSeats: Number(raw.available_seats),
    status: raw.status,
    notes: raw.notes ?? "",
    createdAt: raw.created_at ?? null,
    // Sadece detayda gelir: canlı takip ekranını açabilir miyim (sürücü, onaylı yolcu, admin).
    canTrack: Boolean(raw.can_track),
    // Liste cevabında durak yok; sadece detayda gelir.
    stops: (raw.stops || []).map((stop) => ({
      order: stop.stop_order,
      name: stop.stop_name,
      lat: Number(stop.latitude),
      lng: Number(stop.longitude)
    }))
  };
}

export async function listRides() {
  const data = await apiFetch("/rides");
  return data.rides.map(normalizeRide);
}

export async function getRide(id) {
  const data = await apiFetch(`/rides/${encodeURIComponent(id)}`);
  return normalizeRide(data.ride);
}

// ride: { originName, originLat, ..., departureTime, totalSeats, notes, stops }
export async function createRide(ride) {
  const data = await apiFetch("/rides", { method: "POST", body: ride });
  return normalizeRide(data.ride);
}

// Sürücü: yolculuğu başlat / bitir. Dönen: yeni durum ("in_progress" / "done").
export async function startRide(id) {
  const data = await apiFetch(`/rides/${encodeURIComponent(id)}/start`, { method: "POST" });
  return data.ride.status;
}

export async function finishRide(id) {
  const data = await apiFetch(`/rides/${encodeURIComponent(id)}/finish`, { method: "POST" });
  return data.ride.status;
}
