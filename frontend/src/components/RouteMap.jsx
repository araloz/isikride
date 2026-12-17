import { CircleMarker, Polyline, Tooltip } from "react-leaflet";
import BaseMap from "./BaseMap.jsx";
import FitBounds from "./FitBounds.jsx";

// Bir yolculuğun rotasını gösteren harita.
// points: [{ name, lat, lng, type }]  type: "origin" | "stop" | "destination"
// Sıra önemli: kalkış → ara duraklar → varış.
// İsteğe bağlı (canlı takip — GET /api/tracking/:rideId):
//   road:         [[lat, lng], ...] yol ağına göre gerçek rota (OSRM). Yoksa düz çizgi çizilir.
//   trail:        [[lat, lng], ...] aracın şimdiye kadar gittiği iz
//   livePosition: [lat, lng] aracın son konumu
//   liveLabel:    son konum işaretçisinin yazısı
//   myPosition:   [lat, lng] kullanıcının KENDİ konumu (mavi nokta; sadece bu ekranda)
//   myLabel:      kendi konum işaretçisinin yazısı
//
// Vite'ta Leaflet'in resimli varsayılan işaretçileri bozuk çıkar; bu yüzden
// renkli daire (CircleMarker) kullanıyoruz. Renkler CSS'te .map-point--* sınıflarında.
export default function RouteMap({ points, height = 240, road, trail, livePosition, liveLabel, myPosition, myLabel }) {
  const line = road && road.length > 1 ? road : points.map((p) => [p.lat, p.lng]);
  // Yol rotası noktalardan dışarı taşabilir (kıvrımlar); harita onu da kapsasın.
  const fitPoints = [...points];
  if (road && road.length > 1) {
    for (const [lat, lng] of road) fitPoints.push({ lat, lng });
  }
  if (livePosition) fitPoints.push({ lat: livePosition[0], lng: livePosition[1] });
  if (myPosition) fitPoints.push({ lat: myPosition[0], lng: myPosition[1] });

  return (
    <BaseMap height={height}>
      {line.length > 1 && (
        <Polyline positions={line} pathOptions={{ className: "map-route-line" }} />
      )}
      {trail && trail.length > 1 && (
        <Polyline positions={trail} pathOptions={{ className: "map-trail-line" }} />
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

      {livePosition && (
        <CircleMarker
          center={livePosition}
          radius={11}
          pathOptions={{ className: "map-point map-point--live" }}
        >
          {liveLabel && <Tooltip permanent direction="top">{liveLabel}</Tooltip>}
        </CircleMarker>
      )}

      {myPosition && (
        <CircleMarker
          center={myPosition}
          radius={9}
          pathOptions={{ className: "map-point map-point--me" }}
        >
          {myLabel && <Tooltip permanent direction="bottom">{myLabel}</Tooltip>}
        </CircleMarker>
      )}

      <FitBounds points={fitPoints} />
    </BaseMap>
  );
}
