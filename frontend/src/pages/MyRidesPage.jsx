import EmptyIllustration from "../components/EmptyIllustration.jsx";
import { useTranslation } from "react-i18next";
import TripCardSkeleton from "../components/TripCardSkeleton.jsx";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listMyRides } from "../api/rides.js";
import { listPendingReviews } from "../api/reviews.js";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import TripCard from "../components/TripCard.jsx";
import MyBookingsList from "../components/MyBookingsList.jsx";
import RateUserCard from "../components/RateUserCard.jsx";

const UPCOMING = ["active", "full", "in_progress"];

// S09 - Yolculuklarım
// "İlanlarım": GET /api/rides/mine (geçmiş dahil, gelen isteklerle)
// "Katıldıklarım": GET /api/bookings/mine
// Üstte: puanlanmayı bekleyen yolculuk arkadaşları (GET /api/reviews/pending)
export default function MyRidesPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("driver"); // "driver" | "passenger"
  const [pending, setPending] = useState([]);

  function loadRides() {
    setLoading(true);
    setError("");
    listMyRides()
      .then(setRides)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadRides();
    listPendingReviews().then(setPending).catch(() => setPending([]));
  }, []);

  // Yaklaşanlar: en yakın kalkış önce. Geçmiş: en yeni önce (backend zaten yeniden eskiye).
  const upcoming = rides
    .filter((r) => UPCOMING.includes(r.status))
    .sort((a, b) => new Date(a.departureTime) - new Date(b.departureTime));
  const past = rides.filter((r) => !UPCOMING.includes(r.status));

  function removePending(done) {
    setTimeout(
      () =>
        setPending((cur) =>
          cur.filter((p) => !(p.rideId === done.rideId && p.targetId === done.targetId))
        ),
      1500
    );
  }

  return (
    <div className="page page--with-nav">
      <header className="top-bar">
        <h1 className="top-bar-title">{t("myRides.title")}</h1>
      </header>

      {pending.length > 0 && (
        <section className="sheet sheet--flat rating-section">
          <h2 className="sheet-title">
            ⭐ {t("rating.pendingTitle")}
            <span className="sheet-count"> · {pending.length}</span>
          </h2>
          {pending.map((p) => (
            <RateUserCard key={`${p.rideId}-${p.targetId}`} pending={p} showRoute onRated={removePending} />
          ))}
        </section>
      )}

      <div className="tabs" role="tablist">
        {["driver", "passenger"].map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className="tab"
            onClick={() => setTab(key)}
          >
            {t(key === "driver" ? "myRides.tabDriver" : "myRides.tabPassenger")}
          </button>
        ))}
      </div>

      {tab === "passenger" ? (
        <section className="sheet sheet--flat">
          <h2 className="sheet-title">{t("myRides.joined")}</h2>
          <MyBookingsList pendingReviewRideIds={pending.map((p) => p.rideId)} />
        </section>
      ) : (
        <section className="sheet sheet--flat">
          <h2 className="sheet-title">
            {t("myRides.upcoming")}
            {!loading && !error && <span className="sheet-count"> · {upcoming.length}</span>}
          </h2>

          {loading && <TripCardSkeleton count={2} label={t("common.loading")} />}

          {!loading && error && (
            <>
              <ErrorBox message={error} />
              <Button variant="secondary" onClick={loadRides}>
                {t("common.retry")}
              </Button>
            </>
          )}

          {!loading && !error && upcoming.length === 0 && (
            <div className="empty-state">
              <EmptyIllustration />
              <p>{t("myRides.empty")}</p>
              <Button onClick={() => navigate("/rides/new")}>{t("common.postRide")}</Button>
            </div>
          )}

          {!loading && !error && upcoming.length > 0 && (
            <ul className="trip-list">
              {upcoming.map((ride) => (
                <li key={ride.id}>
                  <TripCard ride={ride} />
                </li>
              ))}
            </ul>
          )}

          {!loading && !error && past.length > 0 && (
            <>
              <h2 className="sheet-title sheet-title--spaced">
                {t("myRides.past")}
                <span className="sheet-count"> · {past.length}</span>
              </h2>
              <ul className="trip-list trip-list--past">
                {past.map((ride) => (
                  <li key={ride.id}>
                    <TripCard ride={ride} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <BottomNav />
    </div>
  );
}
