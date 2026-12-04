import EmptyIllustration from "../components/EmptyIllustration.jsx";
import { useTranslation } from "react-i18next";
import TripCardSkeleton from "../components/TripCardSkeleton.jsx";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { Link, useNavigate } from "react-router-dom";
import { CircleMarker, Popup } from "react-leaflet";
import { listRides } from "../api/rides.js";
import BaseMap from "../components/BaseMap.jsx";
import FitBounds from "../components/FitBounds.jsx";
import TripCard from "../components/TripCard.jsx";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import { getRideStatusInfo } from "../utils/rideStatus.js";
import { formatDayLabel, formatTime } from "../utils/format.js";

// S03 - Ana sayfa / harita
export default function HomePage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();
  const firstName = (user?.fullName || "").trim().split(/\s+/)[0];
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function loadRides() {
    setLoading(true);
    setError("");
    listRides()
      .then(setRides)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  // Sayfa açılınca yolculukları bir kez getir.
  useEffect(() => {
    loadRides();
  }, []);

  const activeCount = rides.filter((ride) => getRideStatusInfo(ride).open).length;
  const origins = rides.map((ride) => ({ lat: ride.originLat, lng: ride.originLng }));

  return (
    <div className="page page--with-nav">
      <div className="home-map">
        <BaseMap height="100%">
          {rides.map((ride) => (
            <CircleMarker
              key={ride.id}
              center={[ride.originLat, ride.originLng]}
              radius={9}
              pathOptions={{ className: "map-point map-point--origin" }}
            >
              <Popup>
                <strong>
                  {formatTime(ride.departureTime)} · {formatDayLabel(ride.departureTime)}
                </strong>
                <br />
                <bdi>{ride.originName}</bdi> {t("trip.arrow")} <bdi>{ride.destinationName}</bdi>
                <br />
                <Link to={`/rides/${ride.id}`}>{t("home.seeDetail")}</Link>
              </Popup>
            </CircleMarker>
          ))}
          <FitBounds points={origins} />
        </BaseMap>

        <button type="button" className="search-bar" onClick={() => navigate("/search")}>
          <span aria-hidden="true">⚲</span>
          <span className="search-bar-text">{t("home.searchPlaceholder")}</span>
          <span className="search-bar-hint">{t("home.searchHint")}</span>
        </button>
      </div>

      <section className="sheet">
        <div className="sheet-handle" aria-hidden="true" />
        <p className="greeting">{t("home.greeting", { name: `\u2068${firstName}\u2069` })}</p>
        <p className="greeting-sub">{t("home.greetingSub")}</p>
        <h2 className="sheet-title">
          {t("home.upcoming")}
          {!loading && !error && (
            <span className="sheet-count"> · {t("home.activeCount", { count: activeCount })}</span>
          )}
        </h2>

        {loading && <TripCardSkeleton count={3} label={t("common.loading")} />}

        {!loading && error && (
          <>
            <ErrorBox message={error} />
            <Button variant="secondary" onClick={loadRides}>
              {t("common.retry")}
            </Button>
          </>
        )}

        {!loading && !error && rides.length === 0 && (
          <div className="empty-state">
            <EmptyIllustration />
            <p>{t("home.empty")}</p>
            <Button onClick={() => navigate("/rides/new")}>{t("common.postRide")}</Button>
          </div>
        )}

        {!loading && !error && rides.length > 0 && (
          <ul className="trip-list">
            {rides.map((ride) => (
              <li key={ride.id}>
                <TripCard ride={ride} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <BottomNav />
    </div>
  );
}
