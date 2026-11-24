import { CircleMarker, Polyline, Tooltip } from "react-leaflet";
import BaseMap from "./BaseMap.jsx";
import FitBounds from "./FitBounds.jsx";

// Bir yolculuğun rotasını gösteren harita.
// points: [{ name, lat, lng, type }]  type: "origin" | "stop" | "destination"
// Sıra önemli: kalkış → ara duraklar → varış.
//
// Vite'ta Leaflet'in resimli varsayılan işaretçileri bozuk çıkar; bu yüzden
// renkli daire (CircleMarker) kullanıyoruz. Renkler global.css'te
// .map-point--origin / --stop / --destination sınıflarında.
export default function RouteMap({ points, height = 240 }) {
  const line = points.map((p) => [p.lat, p.lng]);

  return (
    <BaseMap height={height}>
      {/* ŞİMDİLİK noktalar arası DÜZ çizgi. Gerçek yol rotası (yol ağına göre)
          ileride backend'den gelecek ve bu Polyline onunla değiştirilecek. */}
      {line.length > 1 && (
        <Polyline positions={line} pathOptions={{ className: "map-route-line" }} />
      )}

      {points.map((point, index) => (
        <CircleMarker
          key={`${index}-${point.type}-${point.lat}-${point.lng}`}
          center={[point.lat, point.lng]}
          radius={point.type === "stop" ? 7 : 9}
          pathOptions={{ className: `map-point map-point--${point.type}` }}
        >
          {point.name && <Tooltip>{point.name}</Tooltip>}
        </CircleMarker>
      ))}

      <FitBounds points={points} />
    </BaseMap>
  );
}
