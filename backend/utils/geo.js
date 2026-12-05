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

// Aracın rota üzerindeki yerini bulur.
// routeCoords GeoJSON sırasıyla: [[lng, lat], [lng, lat], ...]  (DİKKAT: önce boylam!)
// Dönüş:
//   distanceFromRoute: noktanın rota çizgisine en kısa mesafesi (metre)
//   remainingM:        o en yakın yerden rotanın SONUNA kadar yol boyu mesafe (metre)
//
// Nasıl: her parçaya (A→B) noktadan dik iner, en yakın parçayı seçeriz. Şehir ölçeğinde
// dünya düz kabul edilebilir: noktanın çevresinde enlem/boylamı metreye çeviriyoruz.
export function locateOnRoute(point, routeCoords) {
  if (!routeCoords || routeCoords.length === 0) {
    return { distanceFromRoute: Infinity, remainingM: 0 };
  }
  if (routeCoords.length === 1) {
    const [lng, lat] = routeCoords[0];
    return { distanceFromRoute: haversineMeters(point, { lat, lng }), remainingM: 0 };
  }

  // Noktayı (0,0) kabul eden düzlem: x = doğuya metre, y = kuzeye metre.
  const metersPerDegLat = (Math.PI / 180) * EARTH_RADIUS_M;
  const metersPerDegLng = metersPerDegLat * Math.cos(toRadians(point.lat));
  const toXY = ([lng, lat]) => ({
    x: (lng - point.lng) * metersPerDegLng,
    y: (lat - point.lat) * metersPerDegLat,
  });

  // Sondan başa: suffix[i] = i. köşeden rotanın sonuna kalan yol.
  const suffix = new Array(routeCoords.length).fill(0);
  for (let i = routeCoords.length - 2; i >= 0; i--) {
    const [lngA, latA] = routeCoords[i];
    const [lngB, latB] = routeCoords[i + 1];
    suffix[i] = suffix[i + 1] + haversineMeters({ lat: latA, lng: lngA }, { lat: latB, lng: lngB });
  }

  let best = { distanceFromRoute: Infinity, remainingM: 0 };
  for (let i = 0; i < routeCoords.length - 1; i++) {
    const a = toXY(routeCoords[i]);
    const b = toXY(routeCoords[i + 1]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    // t: dik izdüşümün parça üzerindeki yeri (0 = A, 1 = B); parçanın dışına taşmasın.
    const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, -(a.x * dx + a.y * dy) / lengthSq));
    const distance = Math.hypot(a.x + t * dx, a.y + t * dy);
    if (distance < best.distanceFromRoute) {
      const segmentLength = suffix[i] - suffix[i + 1];
      best = { distanceFromRoute: distance, remainingM: (1 - t) * segmentLength + suffix[i + 1] };
    }
  }
  return best;
}

// Bir noktanın rota çizgisine en kısa mesafesi (metre).
export function distanceToRouteMeters(point, routeCoords) {
  return locateOnRoute(point, routeCoords).distanceFromRoute;
}