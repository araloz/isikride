import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { listMyBookings } from "../api/bookings.js";
import BookingStatusTag from "./BookingStatusTag.jsx";
import Button from "./Button.jsx";
import EmptyIllustration from "./EmptyIllustration.jsx";
import ErrorBox from "./ErrorBox.jsx";
import TripCardSkeleton from "./TripCardSkeleton.jsx";
import { formatDayLabel, formatTime } from "../utils/format.js";

// Yolculuklarım → "Katıldıklarım": kullanıcının yolcu olarak gönderdiği koltuk istekleri.
// pendingReviewRideIds: puanlanmayı bekleyen yolculukların id'leri (★ Puan ver etiketi için)
export default function MyBookingsList({ pendingReviewRideIds = [] }) {
  const { t } = useTranslation();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  function load() {
    setLoading(true);
    setError("");
    listMyBookings()
      .then((all) => setBookings(all.filter((b) => b.status !== "cancelled_by_user")))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  if (loading) return <TripCardSkeleton count={2} label={t("common.loading")} />;

  if (error) {
    return (
      <>
        <ErrorBox message={error} />
        <Button variant="secondary" onClick={load}>{t("common.retry")}</Button>
      </>
    );
  }

  if (bookings.length === 0) {
    return (
      <div className="empty-state">
        <EmptyIllustration />
        <p>{t("myRides.joinedEmpty")}</p>
      </div>
    );
  }

  return (
    <ul className="trip-list">
      {bookings.map((b) => (
        <li key={b.id}>
          <Link to={`/rides/${b.rideId}`} className="trip-card">
            {b.ride && (
              <div className="trip-card-time">
                <span className="trip-card-hour">{formatTime(b.ride.departureTime)}</span>
                <span className="trip-card-day">{formatDayLabel(b.ride.departureTime)}</span>
              </div>
            )}
            <div className="trip-card-body">
              {b.ride && (
                <p className="trip-card-route">
                  <bdi>{b.ride.originName}</bdi> {t("trip.arrow")} <bdi>{b.ride.destinationName}</bdi>
                </p>
              )}
              <p className="muted-text">
                {b.ride?.driverName} · {t("booking.seatsCount", { count: b.seats })}
              </p>
              <div className="trip-card-tags">
                <BookingStatusTag status={b.status} />
                {pendingReviewRideIds.includes(b.rideId) && (
                  <span className="tag tag--star">★ {t("rating.rateNow")}</span>
                )}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
