import { useTranslation } from "react-i18next";
import { MapContainer, TileLayer } from "react-leaflet";
import { DEFAULT_MAP_CENTER, DEFAULT_MAP_ZOOM } from "../utils/constants.js";

// Tüm haritaların ortak temeli: OpenStreetMap karoları + varsayılan merkez.
// OSM lisansı gereği sağ alttaki attribution (telif yazısı) KALDIRILMAMALI.
export default function BaseMap({ height = 240, className = "", children }) {
  const { t } = useTranslation();
  return (
    <div className={`map-box ${className}`} style={{ height }}>
      <MapContainer
        center={DEFAULT_MAP_CENTER}
        zoom={DEFAULT_MAP_ZOOM}
        scrollWheelZoom={false}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution={`&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> ${t("map.attribution")}`}
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {children}
      </MapContainer>
    </div>
  );
}
