import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { listRides, searchRides } from "../api/rides.js";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import EmptyIllustration from "../components/EmptyIllustration.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import SeatStepper from "../components/SeatStepper.jsx";
import TripCard from "../components/TripCard.jsx";
import TripCardSkeleton from "../components/TripCardSkeleton.jsx";
import RideOptionPicker from "../components/RideOptionPicker.jsx";
import { PLACES } from "../utils/places.js";
import { normalizeText } from "../utils/search.js";
import { forwardGeocode } from "../utils/geocode.js";
import { MAX_SEATS } from "../utils/constants.js";

const PAGE_SIZE = 20;
const RADIUS_OPTIONS = [3, 5, 10, 25]; // km — backend en fazla 25 kabul ediyor
const RATING_OPTIONS = ["", "4", "4.5"];
const SORT_OPTIONS = ["departure", "rating", "seats"];

// URL'deki arama (?from=...&date=...) ↔ form değerleri
// options: "large_items,no_smoking" (URL'de virgülle ayrılmış yolculuk seçenekleri)
const FILTER_KEYS = ["from", "to", "date", "timeFrom", "timeTo", "seats", "minRating", "options", "cost", "sort", "radiusKm"];
const EMPTY_FORM = {
  from: "", to: "", date: "", timeFrom: "", timeTo: "", seats: "", minRating: "", options: "", cost: "", sort: "departure", radiusKm: "3"
};

function formFromParams(params) {
  const form = { ...EMPTY_FORM };
  for (const key of FILTER_KEYS) if (params.get(key)) form[key] = params.get(key);
  return form;
}

// S04 - Yolculuk ara (backend: GET /api/rides ?fromLat&fromLng&toLat&toLng&radiusKm&date&...)
// Yer adı → koordinat: önce hazır noktalar ve ilanlarda geçen yerler, bulunamazsa OpenStreetMap.
// Backend kalkış/varış noktasına VEYA ara duraklardan birine yakın ilanları bulur.
export default function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [form, setForm] = useState(() => formFromParams(searchParams));
  const [showFilters, setShowFilters] = useState(() =>
    ["date", "timeFrom", "timeTo", "seats", "minRating", "options", "cost"].some((k) => searchParams.get(k))
  );
  // Öneriler ve koordinat bulmak için: ilanlarda geçen yerler
  const [knownPlaces, setKnownPlaces] = useState(PLACES);

  const [rides, setRides] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(""); // ör. "Pendik bulunamadı"
  const [lastFilters, setLastFilters] = useState({});
  const searched = FILTER_KEYS.some((k) => k !== "sort" && k !== "radiusKm" && searchParams.get(k));

  useEffect(() => {
    listRides()
      .then((all) => {
        const map = new Map(PLACES.map((p) => [p.name, p]));
        all.forEach((r) => {
          if (!map.has(r.originName)) map.set(r.originName, { name: r.originName, lat: r.originLat, lng: r.originLng });
          if (!map.has(r.destinationName))
            map.set(r.destinationName, { name: r.destinationName, lat: r.destinationLat, lng: r.destinationLng });
        });
        setKnownPlaces([...map.values()]);
      })
      .catch(() => {});
  }, []);

  const suggestions = useMemo(
    () => knownPlaces.map((p) => p.name).sort((a, b) => a.localeCompare(b, "tr")),
    [knownPlaces]
  );

  async function resolvePlace(text) {
    const n = normalizeText(text);
    if (!n) return null;
    const exact = knownPlaces.find((p) => normalizeText(p.name) === n);
    if (exact) return exact;
    const partial = knownPlaces.find((p) => normalizeText(p.name).includes(n));
    if (partial) return partial;
    return forwardGeocode(text);
  }

  // URL'deki aramayı çalıştır (sayfa açılınca ve her "Ara"da).
  async function runSearch(values) {
    setLoading(true);
    setError("");
    setNotice("");
    const filters = { limit: PAGE_SIZE, sort: values.sort, radiusKm: values.radiusKm };
    const missing = [];
    for (const side of ["from", "to"]) {
      if (!values[side].trim()) continue;
      const place = await resolvePlace(values[side]);
      if (place) {
        filters[`${side}Lat`] = place.lat;
        filters[`${side}Lng`] = place.lng;
      } else {
        missing.push(values[side].trim());
      }
    }
    for (const key of ["date", "timeFrom", "timeTo", "seats", "minRating", "options", "cost"]) {
      if (values[key]) filters[key] = values[key];
    }
    if (missing.length > 0) setNotice(t("search.placeNotFound", { places: missing.join(", ") }));
    try {
      const result = await searchRides(filters);
      setRides(result.rides);
      setHasMore(result.hasMore);
      setLastFilters(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runSearch(formFromParams(searchParams));
  }, [searchParams, knownPlaces.length > PLACES.length]);

  async function loadMore() {
    setLoadingMore(true);
    try {
      const result = await searchRides({ ...lastFilters, offset: rides.length });
      setRides((cur) => [...cur, ...result.rides]);
      setHasMore(result.hasMore);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMore(false);
    }
  }

  function apply(values) {
    const params = {};
    for (const key of FILTER_KEYS) {
      const value = String(values[key] ?? "").trim();
      if (value && value !== EMPTY_FORM[key]) params[key] = value;
    }
    setSearchParams(params, { replace: true });
  }

  function set(key, value) {
    setForm((cur) => ({ ...cur, [key]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    apply(form);
  }

  function clearSearch() {
    setForm(EMPTY_FORM);
    setSearchParams({}, { replace: true });
  }

  function pickDestination(name) {
    const next = { ...form, to: name };
    setForm(next);
    apply(next);
  }

  function swap() {
    setForm((cur) => ({ ...cur, from: cur.to, to: cur.from }));
  }

  const applied = formFromParams(searchParams);
  const queryLabel = [applied.from, applied.to].filter(Boolean).join(` ${t("trip.arrow")} `);

  return (
    <div className="page page--with-nav">
      <header className="top-bar">
        <BackButton />
        <h1 className="top-bar-title">{t("search.title")}</h1>
      </header>

      <form className="form-card" onSubmit={handleSubmit} role="search">
        <datalist id="place-suggestions">
          {suggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>

        <div className="field">
          <label className="field-label" htmlFor="search-from">{t("search.from")}</label>
          <div className="field-box">
            <span className="field-icon" aria-hidden="true">●</span>
            <input
              id="search-from"
              className="field-input"
              list="place-suggestions"
              placeholder={t("search.fromPlaceholder")}
              value={form.from}
              onChange={(e) => set("from", e.target.value)}
              autoComplete="off"
            />
          </div>
        </div>

        <button type="button" className="link-button search-swap" onClick={swap}>
          {t("search.swap")}
        </button>

        <div className="field">
          <label className="field-label" htmlFor="search-to">{t("search.to")}</label>
          <div className="field-box">
            <span className="field-icon" aria-hidden="true">◆</span>
            <input
              id="search-to"
              className="field-input"
              list="place-suggestions"
              placeholder={t("search.toPlaceholder")}
              value={form.to}
              onChange={(e) => set("to", e.target.value)}
              autoComplete="off"
              enterKeyHint="search"
            />
          </div>
        </div>

        <div className="chip-row" aria-label={t("search.quickPick")}>
          {PLACES.map((place) => (
            <button
              key={place.name}
              type="button"
              className="chip-button"
              aria-pressed={applied.to === place.name}
              onClick={() => pickDestination(place.name)}
            >
              {place.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="link-button search-filters-toggle"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((v) => !v)}
        >
          ⚙︎ {showFilters ? t("search.hideFilters") : t("search.moreFilters")}
        </button>

        {showFilters && (
          <div className="search-filters">
            <div className="field-row">
              <div className="field">
                <label className="field-label" htmlFor="search-date">{t("search.date")}</label>
                <div className="field-box">
                  <input id="search-date" type="date" className="field-input" value={form.date}
                    onChange={(e) => set("date", e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="search-radius">{t("search.radius")}</label>
                <div className="field-box">
                  <select id="search-radius" className="field-input" value={form.radiusKm}
                    onChange={(e) => set("radiusKm", e.target.value)}>
                    {RADIUS_OPTIONS.map((km) => (
                      <option key={km} value={km}>{t("search.radiusKm", { km })}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label className="field-label" htmlFor="search-time-from">{t("search.timeFrom")}</label>
                <div className="field-box">
                  <input id="search-time-from" type="time" className="field-input" value={form.timeFrom}
                    onChange={(e) => set("timeFrom", e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="search-time-to">{t("search.timeTo")}</label>
                <div className="field-box">
                  <input id="search-time-to" type="time" className="field-input" value={form.timeTo}
                    onChange={(e) => set("timeTo", e.target.value)} />
                </div>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <span className="field-label">{t("search.seats")}</span>
                <SeatStepper
                  id="search-seats"
                  value={Number(form.seats || 1)}
                  min={1}
                  max={MAX_SEATS}
                  onChange={(v) => set("seats", v > 1 ? String(v) : "")}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="search-rating">{t("search.minRating")}</label>
                <div className="field-box">
                  <select id="search-rating" className="field-input" value={form.minRating}
                    onChange={(e) => set("minRating", e.target.value)}>
                    {RATING_OPTIONS.map((r) => (
                      <option key={r} value={r}>{r ? `★ ${r}+` : t("search.anyRating")}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="field">
              <span className="field-label">{t("cost.title")}</span>
              <div className="chip-row">
                {["", "free", "paid"].map((key) => (
                  <button key={key || "any"} type="button" className="chip-button" aria-pressed={form.cost === key}
                    onClick={() => set("cost", key)}>
                    {key ? t(`cost.${key}`) : t("cost.any")}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field-label">{t("search.options")}</span>
              <RideOptionPicker
                selected={form.options ? form.options.split(",") : []}
                onChange={(list) => set("options", list.join(","))}
              />
            </div>

            <div className="field">
              <span className="field-label">{t("search.sort")}</span>
              <div className="chip-row">
                {SORT_OPTIONS.map((key) => (
                  <button key={key} type="button" className="chip-button" aria-pressed={form.sort === key}
                    onClick={() => set("sort", key)}>
                    {t(`search.sortBy.${key}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <Button type="submit">⚲ {t("search.submit")}</Button>
      </form>

      <section className="sheet sheet--flat">
        <div className="search-results-head">
          <h2 className="sheet-title">
            {searched ? t("search.results") : t("search.allUpcoming")}
            {!loading && !error && (
              <span className="sheet-count">
                {" "}· {t("search.resultCount", { count: rides.length })}{hasMore ? "+" : ""}
              </span>
            )}
          </h2>
          {searched && (
            <button type="button" className="link-button" onClick={clearSearch}>
              {t("search.clear")}
            </button>
          )}
        </div>

        {notice && <p className="info-box">{notice}</p>}

        {loading && <TripCardSkeleton count={3} label={t("common.loading")} />}

        {!loading && error && (
          <>
            <ErrorBox message={error} />
            <Button variant="secondary" onClick={() => runSearch(applied)}>
              {t("common.retry")}
            </Button>
          </>
        )}

        {!loading && !error && rides.length === 0 && (
          <div className="empty-state">
            <EmptyIllustration />
            <p>{searched && queryLabel ? t("search.emptyFor", { query: queryLabel }) : t("search.empty")}</p>
            <Button onClick={() => navigate("/rides/new")}>{t("search.postInstead")}</Button>
          </div>
        )}

        {!loading && !error && rides.length > 0 && (
          <>
            <ul className="trip-list">
              {rides.map((ride) => (
                <li key={ride.id}>
                  <TripCard ride={ride} />
                </li>
              ))}
            </ul>
            {hasMore && (
              <Button variant="secondary" loading={loadingMore} onClick={loadMore}>
                {t("search.loadMore")}
              </Button>
            )}
          </>
        )}
      </section>

      <BottomNav />
    </div>
  );
}
