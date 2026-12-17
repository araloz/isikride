import { useTranslation } from "react-i18next";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { getRide, getRideRoute, listMyRides } from "../api/rides.js";
import { listMyBookings } from "../api/bookings.js";
import { listPendingReviews } from "../api/reviews.js";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import RouteMap from "../components/RouteMap.jsx";
import RateUserCard from "../components/RateUserCard.jsx";
import SeatRequestBox from "../components/SeatRequestBox.jsx";
import RideRequestsList from "../components/RideRequestsList.jsx";
import RideActions from "../components/RideActions.jsx";
import LiveTrackingPanel from "../components/LiveTrackingPanel.jsx";
import ReportForm from "../components/ReportForm.jsx";
import RideOptionTags from "../components/RideOptionTags.jsx";
import { useLiveTracking, useShareLocation } from "../hooks/useTracking.js";
import { useMyPosition } from "../hooks/useMyPosition.js";
import { useSocketEvent } from "../realtime/socket.js";
import { getRideStatusInfo } from "../utils/rideStatus.js";
import { formatDate, formatDayLabel, formatRating, formatTime, getInitials } from "../utils/format.js";

// Kalkış → ara duraklar → varış sırasıyla tüm noktalar.
function getRoutePoints(ride) {
  return [
    { name: ride.originName, lat: ride.originLat, lng: ride.originLng, type: "origin" },
    ...ride.stops.map((stop) => ({ name: stop.name, lat: stop.lat, lng: stop.lng, type: "stop" })),
    {
      name: ride.destinationName,
      lat: ride.destinationLat,
      lng: ride.destinationLng,
      type: "destination"
    }
  ];
}

// S05 - Yolculuk detayı
export default function RideDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { t } = useTranslation();

  const [ride, setRide] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");
  // Sürücü için bu ilana gelen istekler (GET /rides/mine), yolcu için kendi son isteği.
  const [bookings, setBookings] = useState([]);
  const [myBooking, setMyBooking] = useState(null);
  // Bu yolculukta puanlamam beklenen kişiler (GET /reviews/pending)
  const [pendingReviews, setPendingReviews] = useState([]);
  // Planlanan YOL rotası (kuş uçuşu değil): yolculuk başlamadan önce de herkese gösterilir.
  const [plannedRoute, setPlannedRoute] = useState(null);
  // Yolcu "Konumumu haritada göster"e basınca kendi konumu (sadece bu ekranda, gönderilmez).
  const [showMe, setShowMe] = useState(false);

  function loadRide() {
    return getRide(id).then(setRide);
  }

  useEffect(() => {
    setLoading(true);
    setNotFound(false);
    setError("");
    loadRide()
      .catch((err) => {
        if (err.status === 404) setNotFound(true);
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    setPlannedRoute(null);
    getRideRoute(id)
      .then((route) => setPlannedRoute(route.line))
      .catch(() => setPlannedRoute(null)); // olmazsa harita düz çizgiyle devam eder
  }, [id]);

  const isMine = Boolean(user && ride && ride.driverId === user.id);

  function loadBookings() {
    if (!ride) return;
    if (isMine) {
      listMyRides()
        .then((mine) => setBookings(mine.find((r) => r.id === ride.id)?.bookings || []))
        .catch(() => setBookings([]));
    } else {
      listMyBookings()
        .then((mine) => {
          // Bu yolculuk için en son isteği al (liste yeniden eskiye sıralı olmayabilir).
          const forRide = mine
            .filter((b) => b.rideId === ride.id)
            .sort((a, b) => new Date(b.requestedAt) - new Date(a.requestedAt));
          setMyBooking(forRide[0] || null);
        })
        .catch(() => setMyBooking(null));
    }
  }

  useEffect(loadBookings, [ride?.id, ride?.status, isMine]);

  const isDone = ride?.status === "done";
  useEffect(() => {
    if (!isDone) return;
    listPendingReviews()
      .then((all) => setPendingReviews(all.filter((p) => p.rideId === ride.id)))
      .catch(() => setPendingReviews([]));
  }, [ride?.id, isDone]);

  // Canlı takip: sadece sürücü ve onaylı yolcu görebilir.
  const isConfirmedPassenger = myBooking?.status === "confirmed";
  const isParticipant = isMine || isConfirmedPassenger;
  const inProgress = ride?.status === "in_progress";
  const tracking = useLiveTracking(id, Boolean(ride) && isParticipant && (inProgress || isDone), inProgress);
  const share = useShareLocation(id);
  const me = useMyPosition(showMe && inProgress && isConfirmedPassenger);

  // Bir istek gönderilince / yanıtlanınca / yolculuk durumu değişince: hepsini yenile.
  function refresh() {
    loadRide().catch(() => {});
    loadBookings();
  }

  // Sürücü yolculuğu başlattı / bitirdi / iptal etti: yolcunun ekranı sayfa yenilemeden güncellensin.
  useSocketEvent("ride:status", (update) => {
    if (update.rideId === id) refresh();
  });

  if (loading) {
    return (
      <div className="page page--with-nav">
        <div className="detail-skeleton" role="status" aria-label={t("detail.loading")}>
          <span className="skeleton" style={{ display: "block", height: 260 }} />
          <div className="form-card">
            <span className="skeleton skeleton--line" style={{ width: "40%", height: 28 }} />
            <span className="skeleton skeleton--line" style={{ width: "90%" }} />
            <span className="skeleton skeleton--line" style={{ width: "75%" }} />
            <span className="skeleton skeleton--line" style={{ width: "60%" }} />
          </div>
        </div>
        <BottomNav />
      </div>
    );
  }

  if (notFound || error) {
    return (
      <div className="page page--with-nav">
        <div className="center-screen">
          {notFound ? (
            <h1 className="center-screen-title">{t("detail.notFound")}</h1>
          ) : (
            <ErrorBox message={error} />
          )}
          <Link to="/">{t("common.backHome")}</Link>
        </div>
        <BottomNav />
      </div>
    );
  }

  const points = getRoutePoints(ride);
  const rating = formatRating(ride.driverRating);
  const status = getRideStatusInfo(ride);
  const car = [ride.driverCarColor, ride.driverCarModel].filter(Boolean).join(" ");
  const pendingCount = bookings.filter((b) => b.status === "pending").length;
  // "Sorun bildir" sadece yolculuk tamamlandıktan sonra ve sadece birlikte yolculuk yapan yolcuya görünür.
  const canReport = !isMine && isDone && isConfirmedPassenger;

  return (
    <div className="page page--with-nav">
      <div className="detail-map">
        <RouteMap
          points={points}
          height={260}
          road={tracking?.route?.length > 1 ? tracking.route : plannedRoute}
          trail={tracking?.trail}
          livePosition={inProgress ? tracking?.lastPosition : null}
          liveLabel={inProgress ? "🚗" : null}
          myPosition={me.position}
          myLabel={me.position ? t("tracking.me") : null}
        />
        <BackButton className="back-button--floating" />
      </div>

      <main className="form-card detail-card">
        <div className="detail-summary">
          <div>
            <p className="detail-time">{formatTime(ride.departureTime)}</p>
            <p className="detail-day">{formatDayLabel(ride.departureTime)}</p>
          </div>
          {status.open ? (
            <span className="tag">
              {t("status.seatsOf", { available: ride.availableSeats, total: ride.totalSeats })}
            </span>
          ) : (
            <span className={`tag ${status.tone ? `tag--${status.tone}` : ""}`}>{status.label}</span>
          )}
        </div>

        {inProgress && isParticipant && (
          <LiveTrackingPanel
            tracking={tracking}
            share={isMine ? share : null}
            myLocation={isMine ? null : { on: showMe, toggle: () => setShowMe((v) => !v), error: me.error, found: Boolean(me.position) }}
          />
        )}

        {/* Dikey çizgili zaman çizelgesi: kalkış → duraklar → varış */}
        <ol className="timeline">
          {points.map((point, index) => (
            <li key={index} className={`timeline-item timeline-item--${point.type}`}>
              <span className="timeline-dot" aria-hidden="true" />
              <span className="timeline-label">{t(`detail.${point.type}`)}</span>
              <span className="timeline-name">{point.name}</span>
            </li>
          ))}
        </ol>

        <Link to={isMine ? "/profile" : `/users/${ride.driverId}`} className="driver-card driver-card--link">
          <span className="avatar avatar--medium" aria-hidden="true">
            {getInitials(ride.driverName)}
          </span>
          <div className="driver-card-info">
            <p className="driver-name">{ride.driverName}</p>
            <p className="driver-rating">
              {rating ? (
                <>
                  <span className="star">★</span> {rating}
                </>
              ) : (
                t("trip.newDriver")
              )}
            </p>
            {(car || ride.driverCarPlate) && (
              <p className="driver-car">
                🚗 {car}
                {ride.driverCarPlate && <span className="plate">{ride.driverCarPlate}</span>}
              </p>
            )}
          </div>
          <span className="driver-card-chevron" aria-hidden="true">›</span>
        </Link>
        {!isMine && car && !ride.driverCarPlate && (
          <p className="field-hint">{t("detail.plateHidden")}</p>
        )}

        {ride.options.length > 0 && (
          <div className="detail-line ride-options-detail">
            <strong>{t("rideOptions.title")}</strong>
            <RideOptionTags options={ride.options} />
          </div>
        )}
        {ride.notes && (
          <p className="detail-line">
            <strong>{t("detail.note")}</strong> {ride.notes}
          </p>
        )}
        {ride.createdAt && (
          <p className="detail-line">
            <strong>{t("detail.createdAt")}</strong> {formatDate(ride.createdAt)}
          </p>
        )}
        <p className="detail-line">
          <strong>{t("detail.price")}</strong> {t(ride.costType === "paid" ? "cost.detailPaid" : "cost.detailFree")}
        </p>

        {isDone && pendingReviews.length > 0 && (
          <section className="rating-section">
            <h2 className="requests-title">
              ⭐ {isMine ? t("rating.ratePassengers") : t("rating.rateDriver")}
            </h2>
            {pendingReviews.map((p) => (
              <RateUserCard key={p.targetId} pending={p} />
            ))}
          </section>
        )}

        {isMine ? (
          <>
            {(ride.status === "active" || ride.status === "full" || inProgress) && (
              <RideActions ride={ride} pendingCount={pendingCount} onChange={refresh} />
            )}
            <RideRequestsList
              bookings={bookings}
              canRespond={ride.status === "active" || ride.status === "full"}
              onChange={refresh}
            />
          </>
        ) : (
          <SeatRequestBox
            ride={ride}
            myBooking={myBooking}
            canRequest={status.open}
            onChange={refresh}
          />
        )}

        {!isMine && !status.open && !myBooking && (
          <p className="muted-text detail-closed">{status.label}</p>
        )}

        {canReport && <ReportForm rideId={ride.id} reportedUserId={ride.driverId} />}
      </main>

      <BottomNav />
    </div>
  );
}
