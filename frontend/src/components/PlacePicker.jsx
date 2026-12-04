import { useTranslation } from "react-i18next";
import { useRef, useState } from "react";
import { CircleMarker, useMapEvents } from "react-leaflet";
import BaseMap from "./BaseMap.jsx";
import FitBounds from "./FitBounds.jsx";
import { PLACES } from "../utils/places.js";
import { LOOKING_UP_PLACE_NAME, reverseGeocode } from "../utils/geocode.js";
import { MAX_PLACE_NAME_LENGTH } from "../utils/constants.js";

// Haritaya tıklanınca onPick({ lat, lng }) çağırır. MapContainer içinde kullanılır.
function MapClickHandler({ onPick }) {
  useMapEvents({
    click(event) {
      onPick({ lat: event.latlng.lat, lng: event.latlng.lng });
    }
  });
  return null;
}

// Bir nokta seçme alanı (Nereden / Nereye / Ara durak).
// value: { name, lat, lng } ya da null.  onChange(yeniDeğer)
// type: "origin" | "stop" | "destination" (işaretçi rengi için)
// onRemove verilirse sağ üstte "Sil" butonu çıkar.
export default function PlacePicker({ id, label, type, value, onChange, onRemove }) {
  const { t } = useTranslation();
  const [mapOpen, setMapOpen] = useState(false);

  // Nominatim cevabı gelene kadar kullanıcı adı elle değiştirmiş olabilir.
  // Cevap geldiğinde en güncel değeri görmek için ref kullanıyoruz.
  const latestValue = useRef(value);
  latestValue.current = value;

  // Seçili nokta hazır listedekilerden biri mi? (açılır listede göstermek için)
  const presetIndex = value
    ? PLACES.findIndex((p) => p.lat === value.lat && p.lng === value.lng)
    : -1;

  function handlePresetChange(event) {
    const index = event.target.value;
    if (index === "") return;
    const place = PLACES[Number(index)];
    onChange({ name: place.name, lat: place.lat, lng: place.lng });
  }

  async function handleMapPick({ lat, lng }) {
    // Koordinatları 5 basamağa yuvarla (~1 m hassasiyet yeterli).
    const point = { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
    onChange({ ...point, name: LOOKING_UP_PLACE_NAME });

    const name = await reverseGeocode(point.lat, point.lng);

    // Bu arada kullanıcı başka bir nokta seçtiyse ya da adı kendisi yazdıysa dokunma.
    const current = latestValue.current;
    if (
      current &&
      current.lat === point.lat &&
      current.lng === point.lng &&
      current.name === LOOKING_UP_PLACE_NAME
    ) {
      onChange({ ...point, name });
    }
  }

  return (
    <div className="field place-picker">
      <div className="place-picker-head">
        <label className="field-label" htmlFor={`${id}-preset`}>
          <span className={`place-dot place-dot--${type}`} aria-hidden="true" />
          {label}
        </label>
        {onRemove && (
          <button type="button" className="link-button link-button--danger" onClick={onRemove}>
            {t("place.remove")}
          </button>
        )}
      </div>

      <div className="place-picker-row">
        <select
          id={`${id}-preset`}
          className="select"
          value={presetIndex === -1 ? "" : String(presetIndex)}
          onChange={handlePresetChange}
        >
          <option value="">{value ? t("place.pickedOnMap") : t("place.choosePreset")}</option>
          {PLACES.map((place, index) => (
            <option key={place.name} value={index}>
              {place.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="chip-button"
          aria-pressed={mapOpen}
          onClick={() => setMapOpen(!mapOpen)}
        >
          {mapOpen ? t("place.closeMap") : t("place.pickOnMap")}
        </button>
      </div>

      {mapOpen && (
        <>
          <p className="field-hint">{t("place.tapHint")}</p>
          <BaseMap height={200} className="place-picker-map">
            <MapClickHandler onPick={handleMapPick} />
            {value && (
              <CircleMarker
                center={[value.lat, value.lng]}
                radius={9}
                pathOptions={{ className: `map-point map-point--${type}` }}
              />
            )}
            <FitBounds points={value ? [value] : []} />
          </BaseMap>
        </>
      )}

      {value && (
        <div className="field-box place-picker-name">
          <input
            id={`${id}-name`}
            className="field-input"
            aria-label={t("place.nameLabel", { label })}
            maxLength={MAX_PLACE_NAME_LENGTH}
            value={value.name}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
