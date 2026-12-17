import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { getRideStatusInfo } from "../utils/rideStatus.js";
import RideOptionTags from "./RideOptionTags.jsx";
import { currentLocale } from "../i18n/index.js";
import { formatDayLabel, formatRating, formatTime, getInitials } from "../utils/format.js";

// Ana sayfadaki yolculuk kartı. Tıklanınca /rides/:id detayına gider.
export default function TripCard({ ride }) {
  const { t } = useTranslation(); // dil değişince kart yeniden çizilsin
  const rating = formatRating(ride.driverRating);
  const status = getRideStatusInfo(ride);
  // Sadece "İlanlarım"da (GET /rides/mine) gelir: yanıt bekleyen istek sayısı
  const pendingCount = (ride.bookings || []).filter((b) => b.status === "pending").length;
  // Sadece konumla aramada gelir: aranan kalkış noktasına uzaklık
  const distance =
    ride.fromDistanceKm !== null && ride.fromDistanceKm !== undefined
      ? t("search.distanceKm", { km: ride.fromDistanceKm.toLocaleString(currentLocale()) })
      : null;

  return (
    <Link to={`/rides/${ride.id}`} className="trip-card">
      <div className="trip-card-time">
        <span className="trip-card-hour">{formatTime(ride.departureTime)}</span>
        <span className="trip-card-day">{formatDayLabel(ride.departureTime)}</span>
      </div>

      <div className="trip-card-body">
        <p className="trip-card-route">
          <bdi>{ride.originName}</bdi> {t("trip.arrow")} <bdi>{ride.destinationName}</bdi>
        </p>

        {ride.driverName && (
        <div className="trip-card-driver">
          <span className="avatar avatar--small" aria-hidden="true">
            {getInitials(ride.driverName)}
          </span>
          <span className="trip-card-driver-name">{ride.driverName}</span>
          {rating ? (
            <span className="trip-card-rating">
              <span className="star">★</span> {rating}
            </span>
          ) : (
            <span className="trip-card-rating trip-card-rating--new">{t("trip.new")}</span>
          )}
        </div>
        )}

        <div className="trip-card-tags">
          <span className={`tag ${status.tone ? `tag--${status.tone}` : ""}`}>{status.label}</span>
          {pendingCount > 0 ? (
            <span className="tag tag--star">🔔 {t("booking.pendingCount", { count: pendingCount })}</span>
          ) : (
            <span className={`tag ${ride.costType === "paid" ? "tag--cost-paid" : "tag--success"}`}>
              {ride.costType === "paid" ? `⛽ ${t("cost.paid")}` : t("common.free")}
            </span>
          )}
          {distance && <span className="tag tag--muted">📍 {distance}</span>}
          <RideOptionTags options={ride.options} compact />
        </div>
      </div>
    </Link>
  );
}
