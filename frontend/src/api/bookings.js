import { apiFetch } from "./client.js";
import { fromApiPreferences } from "../utils/preferences.js";

// Koltuk istekleri — backend: routes/bookings.js
//   POST /api/bookings                { rideId, seats, pickupPoint?, notes? }
//   GET  /api/bookings/mine           yolcu olarak isteklerim
//   POST /api/bookings/:id/approve    sürücü onaylar
//   POST /api/bookings/:id/reject     sürücü reddeder
//   POST /api/bookings/:id/cancel     yolcu iptal eder (kalkıştan önce)
// Sürücüye gelen istekler GET /api/rides/mine içinde gelir (api/rides.js).
//
// Koltuklar istek ANINDA ayrılır; sürücü 30 dk içinde yanıt vermezse
// (ya da kalkış saati gelirse) istek "timeout_cancelled" olur.

export const BOOKING_STATUSES = [
  "pending",
  "confirmed",
  "rejected",
  "timeout_cancelled",
  "cancelled_by_user",
  "ride_cancelled"
];
// Hâlâ geçerli (koltuk tutan) istekler
export const LIVE_BOOKING_STATUSES = ["pending", "confirmed"];

export const MAX_PICKUP_LENGTH = 100;
export const MAX_BOOKING_NOTES_LENGTH = 300;

const num = (value) => (value === null || value === undefined ? null : Number(value));

// Backend snake_case → uygulama camelCase
export function normalizeBooking(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    rideId: raw.ride_id,
    status: raw.status,
    seats: Number(raw.seats_requested ?? raw.seats ?? 1),
    pickupPoint: raw.pickup_point ?? "",
    notes: raw.passenger_notes ?? "",
    requestedAt: raw.requested_at ?? null,
    expiresAt: raw.expires_at ?? null,
    respondedAt: raw.responded_at ?? null,
    // Sürücü görünümünde (GET /rides/mine)
    passengerId: raw.passenger_id ?? null,
    passengerName: raw.passenger_name ?? "",
    passengerRating: num(raw.passenger_rating),
    passengerPreferences: fromApiPreferences(raw.passenger_preferences),
    // Yolcu görünümünde (GET /bookings/mine): yolculuk özeti
    ride: raw.origin_name
      ? {
          id: raw.ride_id,
          originName: raw.origin_name,
          destinationName: raw.destination_name,
          departureTime: raw.departure_time,
          costType: raw.cost_type ?? "free",
          driverName: raw.driver_name ?? "",
          driverRating: num(raw.driver_rating)
        }
      : null
  };
}

// costAcknowledged: ücretli ilanda yolcu "ödeme elden yapılır" uyarısını onayladı mı
export async function requestSeat(rideId, { seats = 1, pickupPoint = "", notes = "", costAcknowledged = false } = {}) {
  const body = { rideId, seats };
  if (costAcknowledged) body.costAcknowledged = true;
  if (pickupPoint.trim() !== "") body.pickupPoint = pickupPoint.trim();
  if (notes.trim() !== "") body.notes = notes.trim();
  const data = await apiFetch("/bookings", { method: "POST", body });
  return normalizeBooking(data.booking);
}

export async function listMyBookings() {
  const data = await apiFetch("/bookings/mine");
  return data.bookings.map(normalizeBooking);
}

// action: "approve" | "reject" (sürücü) ya da "cancel" (yolcu)
export async function respondToBooking(bookingId, action) {
  const data = await apiFetch(`/bookings/${encodeURIComponent(bookingId)}/${action}`, {
    method: "POST"
  });
  return normalizeBooking(data.booking);
}
