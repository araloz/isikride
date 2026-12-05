import { useEffect, useMemo } from "react";
import L from "leaflet";
import { CircleMarker, Marker, Polyline, Tooltip, useMap } from "react-leaflet";
import BaseMap from "./BaseMap.jsx";
import FitBounds from "./FitBounds.jsx";

// Canlı takip haritası: planlanan rota, gidilen iz ve araç(lar).
//
//   route:    [[lat, lng], ...]          planlanan rota (backend'in OSRM çizgisi)
//   trail:    [{ lat, lng }, ...]        aracın gerçekten gittiği yol
//   endpoints:[{ name, lat, lng, type }] kalkış/varış ("origin" | "destination")
//   cars:     [{ id, lat, lng, label, alert, selected }]
//   fitTo:    haritanın ilk açılışta sığdırılacağı noktalar [{ lat, lng }]
//   focus:    { lat, lng } verilirse harita oraya kayar (yeni nesne = yeni kayma)
//
// Vite'ta Leaflet'in resimli işaretçileri bozuk çıktığı için araç, CSS'li bir
// "divIcon" (global.css'te .car-marker) ile çiziliyor.

const iconCache = new Map();
function carIcon(alert, selected) {
  const key = `${alert}-${selected}`;
  if (!iconCache.has(key)) {
    const classes = ["car-marker", alert && "car-marker--alert", selected && "car-marker--selected"]
      .filter(Boolean)
      .join(" ");
    iconCache.set(
      key,
      L.divIcon({
        className: "",
        html: `<div class="${classes}"><span aria-hidden="true">🚗</span></div>`,
        iconSize: [38, 38],
        iconAnchor: [19, 19]
      })
    );
  }
  return iconCache.get(key);
}

// focus değişince haritayı o noktaya kaydırır (MapContainer'ın içinde olmalı).
function FocusOn({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.setView([target.lat, target.lng], Math.max(map.getZoom(), 14));
  }, [map, target]);
  return null;
}

export default function LiveMap({
  route = [],
  trail = [],
  endpoints = [],
  cars = [],
  fitTo = [],
  focus = null,
  onCarClick,
  height = 320
}) {
  const trailLine = useMemo(() => trail.map((p) => [p.lat, p.lng]), [trail]);

  return (
    <BaseMap height={height}>
      {route.length > 1 && (
        <Polyline positions={route} pathOptions={{ className: "live-route-line" }} />
      )}
      {trailLine.length > 1 && (
        <Polyline positions={trailLine} pathOptions={{ className: "live-trail-line" }} />
      )}

      {endpoints.map((point) => (
        <CircleMarker
          key={point.type}
          center={[point.lat, point.lng]}
          radius={9}
          pathOptions={{ className: `map-point map-point--${point.type}` }}
        >
          {point.name && <Tooltip>{point.name}</Tooltip>}
        </CircleMarker>
      ))}

      {cars.map((car) => (
        <Marker
          key={car.id}
          position={[car.lat, car.lng]}
          icon={carIcon(Boolean(car.alert), Boolean(car.selected))}
          eventHandlers={onCarClick ? { click: () => onCarClick(car.id) } : undefined}
          zIndexOffset={car.selected ? 1000 : 0}
        >
          {car.label && <Tooltip direction="top" offset={[0, -18]}>{car.label}</Tooltip>}
        </Marker>
      ))}

      <FitBounds points={fitTo} padding={56} />
      <FocusOn target={focus} />
    </BaseMap>
  );
}
