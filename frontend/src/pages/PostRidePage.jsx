import { useTranslation } from "react-i18next";
import { showToast } from "../utils/toast.js";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createRide, previewRoute } from "../api/rides.js";
import { resendVerification, updateMe } from "../api/auth.js";
import { isValidPlate } from "../utils/validation.js";
import { useAuth } from "../context/AuthContext.jsx";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import PlacePicker from "../components/PlacePicker.jsx";
import RouteMap from "../components/RouteMap.jsx";
import SeatStepper from "../components/SeatStepper.jsx";
import RideOptionPicker from "../components/RideOptionPicker.jsx";
import CostTypePicker from "../components/CostTypePicker.jsx";
import { rideOptionsFromProfile } from "../utils/rideOptions.js";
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
  const { t } = useTranslation();
  const { user, refreshUser, setUser } = useAuth();
  const [resending, setResending] = useState(false);

  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  // Her durağın React için sabit bir "key"i olsun diye { key, place } tutuyoruz.
  const [stops, setStops] = useState([]);
  const nextStopKey = useRef(1);
  const [date, setDate] = useState(todayInputValue());
  const [time, setTime] = useState("");
  const [seats, setSeats] = useState(DEFAULT_SEATS);
  // Ücret: "free" | "paid". Varsayılan YOK: sürücü bilerek seçsin.
  const [costType, setCostType] = useState("");
  const [notes, setNotes] = useState("");
  // Yolculuk seçenekleri (bagaj, sigara, müzik...): profildeki SÜRÜCÜ tercihleriyle önceden işaretli gelir.
  const [rideOptions, setRideOptions] = useState(() => rideOptionsFromProfile(user.driverPreferences));
  // Araç bilgileri profilden gelir; burada değiştirilirse ilanla birlikte profile de kaydedilir
  // (ilan detayında sürücünün aracı profilden gösterilir).
  const [carModel, setCarModel] = useState(user.carModel || "");
  const [carColor, setCarColor] = useState(user.carColor || "");
  const [carPlate, setCarPlate] = useState(user.carPlate || "");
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

  // İlan neden henüz yayınlanamıyor? Butonun hemen üstünde madde madde gösterilir.
  const blockers = [];
  if (!user.emailVerified) blockers.push("verify");
  if (!isPlaceComplete(origin)) blockers.push("origin");
  if (!stops.every((s) => isPlaceComplete(s.place))) blockers.push("stops");
  if (!isPlaceComplete(destination)) blockers.push("destination");
  if (!date) blockers.push("date");
  if (!time) blockers.push("time");
  if (isPast) blockers.push("past");
  if (!costType) blockers.push("cost");
  if (carModel.trim() === "") blockers.push("carModel");
  if (carPlate.trim() === "") blockers.push("carPlate");
  else if (!isValidPlate(carPlate)) blockers.push("plateInvalid");

  async function resend() {
    setResending(true);
    try {
      await resendVerification();
      showToast(t("verify.resent"), "success");
    } catch (err) {
      if (err.code === "EMAIL_ALREADY_VERIFIED") await refreshUser().catch(() => {});
      else showToast(err.message, "error");
    } finally {
      setResending(false);
    }
  }

  // Önizleme haritası için seçilmiş noktalar (sırayla).
  const previewPoints = [];
  if (origin) previewPoints.push({ ...origin, type: "origin" });
  stops.forEach((s) => {
    if (s.place) previewPoints.push({ ...s.place, type: "stop" });
  });
  if (destination) previewPoints.push({ ...destination, type: "destination" });

  // Önizlemede kuş uçuşu çizgi yerine YOL rotası: kalkış ve varış seçilince (ve her değişiklikte)
  // biraz bekleyip backend'den rotayı ister. Gelene kadar / gelmezse düz çizgi görünür.
  const [previewRoad, setPreviewRoad] = useState(null);
  const routeKey =
    origin && destination
      ? previewPoints.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|")
      : "";
  useEffect(() => {
    setPreviewRoad(null);
    if (!routeKey) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      previewRoute(previewPoints)
        .then((route) => !cancelled && setPreviewRoad(route.line))
        .catch(() => {});
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // previewPoints her render'da yeni dizi; değişikliği routeKey yakalıyor.
  }, [routeKey]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit || blockers.length > 0) return;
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
      stops: stops.map((s) => toApiPlace(s.place)),
      options: rideOptions,
      costType
    };
    if (notes.trim() !== "") body.notes = notes.trim();

    try {
      const carChanges = {};
      if (carModel.trim() !== (user.carModel || "")) carChanges.carModel = carModel.trim();
      if (carColor.trim() !== (user.carColor || "")) carChanges.carColor = carColor.trim();
      if (carPlate.trim() !== (user.carPlate || "")) carChanges.carPlate = carPlate.trim();
      if (Object.keys(carChanges).length > 0) setUser(await updateMe(carChanges));

      const ride = await createRide(body);
      showToast(t("post.success"), "success");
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
        <h1 className="top-bar-title">{t("post.title")}</h1>
      </header>

      <form className="form-card" onSubmit={handleSubmit} noValidate>
        {/* Backend: e-postası doğrulanmamış kullanıcı ilan veremez (EMAIL_NOT_VERIFIED) */}
        {!user.emailVerified && <p className="info-box">{t("verify.neededToPost")}</p>}
        <ErrorBox message={error} />

        <PlacePicker
          id="origin"
          label={t("post.from")}
          type="origin"
          value={origin}
          onChange={setOrigin}
        />

        {stops.map((s, index) => (
          <PlacePicker
            key={s.key}
            id={`stop-${s.key}`}
            label={t("post.stop", { n: index + 1 })}
            type="stop"
            value={s.place}
            onChange={(place) => updateStop(s.key, place)}
            onRemove={() => removeStop(s.key)}
          />
        ))}

        {stops.length < MAX_STOPS && (
          <button type="button" className="add-stop-button" onClick={addStop}>
            {t("post.addStop")}
          </button>
        )}

        <PlacePicker
          id="destination"
          label={t("post.to")}
          type="destination"
          value={destination}
          onChange={setDestination}
        />

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor="date">{t("post.date")}</label>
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
            <label className="field-label" htmlFor="time">{t("post.time")}</label>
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
            {t("post.pastTime")}
          </p>
        )}

        <div className="field">
          <label className="field-label" htmlFor="seats">{t("post.seats")}</label>
          <SeatStepper id="seats" value={seats} min={MIN_SEATS} max={MAX_SEATS} onChange={setSeats} />
        </div>

        <div className="field">
          <span className="field-label">{t("cost.title")}</span>
          <CostTypePicker value={costType} onChange={setCostType} />
          {costType === "paid" ? (
            <div className="cost-notice" role="note">
              <p className="cost-notice-title">⚠️ {t("cost.driverNoticeTitle")}</p>
              <p className="cost-notice-text">{t("cost.driverNotice")}</p>
            </div>
          ) : (
            <p className="field-hint">{t("cost.noInApp")}</p>
          )}
        </div>

        <h3 className="profile-subtitle">🚗 {t("post.carTitle")}</h3>
        <div className="field">
          <label className="field-label" htmlFor="carModel">{t("post.carModel")}</label>
          <div className="field-box">
            <input
              id="carModel"
              className="field-input"
              maxLength={50}
              placeholder={t("profile.carModelPlaceholder")}
              value={carModel}
              onChange={(e) => setCarModel(e.target.value)}
            />
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="carColor">{t("profile.carColor")}</label>
          <div className="field-box">
            <input
              id="carColor"
              className="field-input"
              maxLength={30}
              placeholder={t("profile.carColorPlaceholder")}
              value={carColor}
              onChange={(e) => setCarColor(e.target.value)}
            />
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="carPlate">{t("profile.carPlate")}</label>
          <div className={`field-box profile-plate ${carPlate.trim() !== "" && !isValidPlate(carPlate) ? "field-box--error" : ""}`}>
            <input
              id="carPlate"
              className="field-input"
              maxLength={12}
              placeholder="34 ABC 123"
              value={carPlate}
              onChange={(e) => setCarPlate(e.target.value)}
            />
          </div>
          <p className="field-hint">{t("post.carHint")}</p>
        </div>

        <div className="field">
          <span className="field-label">{t("rideOptions.title")}</span>
          <p className="field-hint">
            {t("rideOptions.hint")} <Link to="/profile">{t("rideOptions.editDriverPrefs")}</Link>
          </p>
          <RideOptionPicker selected={rideOptions} onChange={setRideOptions} />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="notes">{t("post.notes")}</label>
          <textarea
            id="notes"
            className="textarea"
            rows={3}
            maxLength={MAX_NOTES_LENGTH}
            placeholder={t("post.notesPlaceholder")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <p className="field-hint counter">
            {notes.length} / {MAX_NOTES_LENGTH}
          </p>
        </div>

        <div className="field">
          <span className="field-label">{t("post.preview")}</span>
          <RouteMap points={previewPoints} height={200} road={previewRoad} />
        </div>

        <div className="warning-box">
          {t("post.bookingWarning", { minutes: BOOKING_TIMEOUT_MINUTES })}
        </div>

        {blockers.length > 0 && !submitting && (
          <div className="blockers-box" role="status">
            <p className="blockers-title">{t("post.blockersTitle")}</p>
            <ul className="blockers-list">
              {blockers.map((key) => (
                <li key={key}>
                  {t(`post.blocker.${key}`)}
                  {key === "verify" && (
                    <button
                      type="button"
                      className="link-button blockers-action"
                      disabled={resending}
                      onClick={resend}
                    >
                      {t("verify.resend")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <Button type="submit" loading={submitting} disabled={blockers.length > 0 || !canSubmit}>
          {t("post.submit")}
        </Button>
      </form>

      <BottomNav />
    </div>
  );
}
