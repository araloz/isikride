// Bir ilanın PLANLANAN rotası (kalkış → ara duraklar → varış), yol ağına göre (OSRM).
// İlk istendiğinde hesaplanır ve rides tablosuna kaydedilir; sonra hep kayıtlı olan kullanılır.
// Hem ilan sayfası (GET /api/rides/:id/route) hem canlı takip (routes/tracking.js) kullanır.
import { pool } from "../db.js";
import { getRoute } from "./routing.js";

// ride: en az { id, origin_lat, origin_lng, dest_lat, dest_lng }
export async function savePlannedRoute(ride) {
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
