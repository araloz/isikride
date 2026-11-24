import { Link } from "react-router-dom";
import { formatDayLabel, formatRating, formatTime, getInitials } from "../utils/format.js";

// Ana sayfadaki yolculuk kartı. Tıklanınca /rides/:id detayına gider.
export default function TripCard({ ride }) {
  const rating = formatRating(ride.driverRating);
  const isFull = ride.status === "full" || ride.availableSeats <= 0;

  return (
    <Link to={`/rides/${ride.id}`} className="trip-card">
      <div className="trip-card-time">
        <span className="trip-card-hour">{formatTime(ride.departureTime)}</span>
        <span className="trip-card-day">{formatDayLabel(ride.departureTime)}</span>
      </div>

      <div className="trip-card-body">
        <p className="trip-card-route">
          {ride.originName} → {ride.destinationName}
        </p>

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
            <span className="trip-card-rating trip-card-rating--new">Yeni</span>
          )}
        </div>

        <div className="trip-card-tags">
          {isFull ? (
            <span className="tag tag--error">Dolu</span>
          ) : (
            <span className="tag">{ride.availableSeats} koltuk kaldı</span>
          )}
          <span className="tag tag--success">Ücretsiz</span>
        </div>
      </div>
    </Link>
  );
}
