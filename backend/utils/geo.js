// Coğrafi hesaplar. Noktalar { lat, lng } biçiminde.

const EARTH_RADIUS_M = 6371000;
const toRadians = (degrees) => (degrees * Math.PI) / 180;

// İki nokta arasındaki kuş uçuşu mesafe (metre) — Haversine formülü.
export function haversineMeters(a, b) {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// Bir noktanın rota çizgisine en yakın mesafesi (metre).
// routeCoords GeoJSON sırasıyla: [[lng, lat], [lng, lat], ...]  (DİKKAT: önce boylam!)
// Basitleştirme: çizginin köşe noktalarına olan en kısa mesafe. OSRM'in rotası
// sık noktalı olduğu için bu, şehir içi ölçekte yeterince doğru.
export function distanceToRouteMeters(point, routeCoords) {
  let min = Infinity;
  for (const [lng, lat] of routeCoords) {
    const d = haversineMeters(point, { lat, lng });
    if (d < min) min = d;
  }
  return min;
}