import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createRide } from "../api/rides.js";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import PlacePicker from "../components/PlacePicker.jsx";
import RouteMap from "../components/RouteMap.jsx";
import SeatStepper from "../components/SeatStepper.jsx";
import { LOOKING_UP_PLACE_NAME } from "../utils/geocode.js";
import {
  BOOKING_TIMEOUT_MINUTES,
  DEFAULT_SEATS,
  MAX_NOTES_LENGTH,
  MAX_SEATS,
  MAX_STOPS,
  MIN_SEATS
} from "../utils/constants.js";

// Bugünün tarihi, <input type="date"> biçiminde: "2026-11-24" (kullanıcının yerel saati)
function todayInputValue() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

// Nokta seçilmiş ve adı yazılmış mı?
function isPlaceComplete(place) {
  return Boolean(place && place.name.trim() !== "" && place.name !== LOOKING_UP_PLACE_NAME);
}

// Backend'in beklediği biçim: { name, lat, lng }
function toApiPlace(place) {
  return { name: place.name.trim(), lat: place.lat, lng: place.lng };
}

// S08 - Yolculuk ilanı ver
export default function PostRidePage() {
  const navigate = useNavigate();

  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  // Her durağın React için sabit bir "key"i olsun diye { key, place } tutuyoruz.
  const [stops, setStops] = useState([]);
  const nextStopKey = useRef(1);
  const [date, setDate] = useState(todayInputValue());
  const [time, setTime] = useState("");
  const [seats, setSeats] = useState(DEFAULT_SEATS);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function addStop() {
    if (stops.length >= MAX_STOPS) return;
    setStops([...stops, { key: nextStopKey.current, place: null }]);
    nextStopKey.current += 1;
  }

  function updateStop(key, place) {
    // Fonksiyonel güncelleme: geocoding cevabı geç gelse bile en güncel listeyi kullanır.
    setStops((current) => current.map((s) => (s.key === key ? { ...s, place } : s)));
  }

  function removeStop(key) {
    setStops(stops.filter((s) => s.key !== key));
  }

  // "2026-11-24" + "17:00" → kullanıcının yerel saatiyle bir Date.
  // (Saat dilimi yazılmayan bu biçimi tarayıcı yerel saat olarak yorumlar.)
  const departure = date && time ? new Date(`${date}T${time}`) : null;
  const isPast = departure !== null && departure <= new Date();

  const canSubmit =
    isPlaceComplete(origin) &&
    isPlaceComplete(destination) &&
    stops.every((s) => isPlaceComplete(s.place)) &&
    departure !== null &&
    !isPast &&
    notes.length <= MAX_NOTES_LENGTH;

  // Önizleme haritası için seçilmiş noktalar (sırayla).
  const previewPoints = [];
  if (origin) previewPoints.push({ ...origin, type: "origin" });
  stops.forEach((s) => {
    if (s.place) previewPoints.push({ ...s.place, type: "stop" });
  });
  if (destination) previewPoints.push({ ...destination, type: "destination" });

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setError("");
    setSubmitting(true);

    const start = toApiPlace(origin);
    const end = toApiPlace(destination);
    const body = {
      originName: start.name,
      originLat: start.lat,
      originLng: start.lng,
      destinationName: end.name,
      destinationLat: end.lat,
      destinationLng: end.lng,
      departureTime: departure.toISOString(), // UTC, ör. "2026-11-24T14:00:00.000Z"
      totalSeats: seats,
      stops: stops.map((s) => toApiPlace(s.place))
    };
    if (notes.trim() !== "") body.notes = notes.trim();

    try {
      const ride = await createRide(body);
      navigate(`/rides/${ride.id}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className="page page--with-nav">
      <header className="top-bar">
        <BackButton />
        <h1 className="top-bar-title">Yolculuk ilanı ver</h1>
      </header>

      <form className="form-card" onSubmit={handleSubmit} noValidate>
        <ErrorBox message={error} />

        <PlacePicker
          id="origin"
          label="Nereden"
          type="origin"
          value={origin}
          onChange={setOrigin}
        />

        {stops.map((s, index) => (
          <PlacePicker
            key={s.key}
            id={`stop-${s.key}`}
            label={`Ara durak ${index + 1}`}
            type="stop"
            value={s.place}
            onChange={(place) => updateStop(s.key, place)}
            onRemove={() => removeStop(s.key)}
          />
        ))}

        {stops.length < MAX_STOPS && (
          <button type="button" className="add-stop-button" onClick={addStop}>
            + Ara durak ekle
          </button>
        )}

        <PlacePicker
          id="destination"
          label="Nereye"
          type="destination"
          value={destination}
          onChange={setDestination}
        />

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="date">Tarih</label>
            <div className="field-box">
              <input
                id="date"
                type="date"
                className="field-input"
                min={todayInputValue()}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="time">Kalkış saati</label>
            <div className={`field-box ${isPast ? "field-box--error" : ""}`}>
              <input
                id="time"
                type="time"
                className="field-input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </div>
          </div>
        </div>
        {isPast && (
          <p className="field-hint field-hint--error form-warning">
            ⚠ Geçmiş bir saat seçtin. Lütfen ileri bir zaman seç.
          </p>
        )}

        <div className="field">
          <label className="field-label" htmlFor="seats">Boş koltuk</label>
          <SeatStepper id="seats" value={seats} min={MIN_SEATS} max={MAX_SEATS} onChange={setSeats} />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="notes">Not (araç bilgisi vb.)</label>
          <textarea
            id="notes"
            className="textarea"
            rows={3}
            maxLength={MAX_NOTES_LENGTH}
            placeholder="ör. Gri Renault Clio · 34 ABC 123"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <p className="field-hint counter">
            {notes.length} / {MAX_NOTES_LENGTH}
          </p>
        </div>

        <div className="field">
          <span className="field-label">Rota önizleme</span>
          <RouteMap points={previewPoints} height={200} />
        </div>

        <div className="warning-box">
          ⚠ Koltuk isteklerine {BOOKING_TIMEOUT_MINUTES} dakika içinde yanıt vermelisin.
        </div>

        <Button type="submit" loading={submitting} disabled={!canSubmit}>
          İlanı Yayınla
        </Button>
        {!canSubmit && !submitting && (
          <p className="field-hint form-hint">
            Nereden, Nereye, tarih ve saat zorunlu. Eklediğin ara durakları da seçmelisin.
          </p>
        )}
      </form>

      <BottomNav />
    </div>
  );
}
