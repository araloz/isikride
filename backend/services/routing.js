// Harita / rota servisi (SDD: IMapRoutingService).
// OSRM (OpenStreetMap verisiyle çalışan açık kaynak rota motoru) kullanır.
// OSRM'e ulaşılamazsa kuş uçuşu mesafeden TAHMİN üretir (SDD: harita servisi kesintisinde yedek plan).
import { config } from "../config.js";
import { haversineMeters } from "../utils/geo.js";

const OSRM_TIMEOUT_MS = 4000;
const ROAD_FACTOR = 1.3;        // yol, kuş uçuşundan ortalama ~%30 uzun
const FALLBACK_SPEED_KMH = 50;  // tahminde kullanılan ortalama hız

// points: [{ lat, lng }, ...] sırayla (kalkış → duraklar → varış)
// Dönüş: { distanceM, durationS, geometry: [[lng, lat], ...], source: "osrm" | "estimate" }
export async function getRoute(points) {
  try {
    // OSRM koordinatları "boylam,enlem" sırasıyla ister.
    const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
    const url = `${config.osrmUrl}/route/v1/driving/${coords}?overview=full&geometries=geojson`;

    const response = await fetch(url, { signal: AbortSignal.timeout(OSRM_TIMEOUT_MS) });
    const data = await response.json();
    if (!response.ok || data.code !== "Ok" || !data.routes?.length) {
      throw new Error(`OSRM cevabı: ${data.code || response.status}`);
    }

    const route = data.routes[0];
    return {
      distanceM: Math.round(route.distance),
      durationS: Math.round(route.duration),
      geometry: route.geometry.coordinates,
      source: "osrm",
    };
  } catch (err) {
    console.error("Rota servisine ulaşılamadı, tahmin kullanılıyor:", err.message);
    return estimateRoute(points);
  }
}

// Yedek: noktalar arası kuş uçuşu mesafe × yol katsayısı, sabit ortalama hız.
function estimateRoute(points) {
  let straight = 0;
  for (let i = 1; i < points.length; i++) {
    straight += haversineMeters(points[i - 1], points[i]);
  }
  const distanceM = Math.round(straight * ROAD_FACTOR);
  return {
    distanceM,
    durationS: Math.round(distanceM / ((FALLBACK_SPEED_KMH * 1000) / 3600)),
    geometry: points.map((p) => [p.lng, p.lat]),
    source: "estimate",
  };
}