import { useEffect } from "react";
import { useMap } from "react-leaflet";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "../utils/constants.js";

// Haritayı verilen noktaların hepsi görünecek şekilde yakınlaştırır.
// points: [{ lat, lng }, ...]. MapContainer'ın İÇİNDE kullanılmalı.
export default function FitBounds({ points }) {
  const map = useMap();

  // Noktalar değişmediği sürece haritayı tekrar oynatmamak için
  // koordinatlardan bir metin anahtar üretip effect'e onu veriyoruz.
  const key = points.map((p) => `${p.lat},${p.lng}`).join("|");

  useEffect(() => {
    if (points.length === 0) {
      map.setView(DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM);
    } else if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 13);
    } else {
      map.fitBounds(
        points.map((p) => [p.lat, p.lng]),
        { padding: [32, 32] }
      );
    }
    // (points yerine key: her render'da yeni dizi gelse de anahtar aynıysa çalışmaz)
  }, [map, key]);

  return null;
}
