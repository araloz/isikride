import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { getRide } from "../api/rides.js";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import RouteMap from "../components/RouteMap.jsx";
import { formatDayLabel, formatRating, formatTime, getInitials } from "../utils/format.js";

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

// Canlı takip ekranına giden buton (yoksa null).
// Sürücü: başlamadan önce de girer (oradan başlatır). Yolcu/admin: yoldayken ya da bitince.
function getLiveAction(ride, isMine) {
  if (!ride.canTrack) return null;
  if (isMine && (ride.status === "active" || ride.status === "full")) {
    return { label: "Yolculuğu başlat / canlı takip", variant: "primary" };
  }
  if (ride.status === "in_progress") return { label: "● Canlı takibi aç", variant: "primary" };
  if (ride.status === "done") return { label: "Gidilen yolu gör", variant: "outline" };
  return null;
}

// S05 - Yolculuk detayı
export default function RideDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [ride, setRide] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    setNotFound(false);
    setError("");
    getRide(id)
      .then(setRide)
      .catch((err) => {
        if (err.status === 404) setNotFound(true);
        else setError(err.message);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="page page--with-nav">
        <p className="muted-text page-message">Yolculuk yükleniyor...</p>
        <BottomNav />
      </div>
    );
  }

  if (notFound || error) {
    return (
      <div className="page page--with-nav">
        <div className="center-screen">
          {notFound ? (
            <h1 className="center-screen-title">Yolculuk bulunamadı</h1>
          ) : (
            <ErrorBox message={error} />
          )}
          <Link to="/">Ana sayfaya dön</Link>
        </div>
        <BottomNav />
      </div>
    );
  }

  const points = getRoutePoints(ride);
  const rating = formatRating(ride.driverRating);
  const isMine = user && ride.driverId === user.id;
  const liveAction = getLiveAction(ride, isMine);

  return (
    <div className="page page--with-nav">
      <div className="detail-map">
        <RouteMap points={points} height={260} />
        <BackButton className="back-button--floating" />
      </div>

      <main className="form-card detail-card">
        <div className="detail-summary">
          <div>
            <p className="detail-time">{formatTime(ride.departureTime)}</p>
            <p className="detail-day">{formatDayLabel(ride.departureTime)}</p>
          </div>
          {ride.status === "full" ? (
            <span className="tag tag--error">Dolu</span>
          ) : (
            <span className="tag">
              {ride.availableSeats} / {ride.totalSeats} koltuk boş
            </span>
          )}
        </div>

        {/* Dikey çizgili zaman çizelgesi: kalkış → duraklar → varış */}
        <ol className="timeline">
          {points.map((point, index) => (
            <li key={index} className={`timeline-item timeline-item--${point.type}`}>
              <span className="timeline-dot" aria-hidden="true" />
              <span className="timeline-label">
                {point.type === "origin" && "Kalkış"}
                {point.type === "stop" && "Ara durak"}
                {point.type === "destination" && "Varış"}
              </span>
              <span className="timeline-name">{point.name}</span>
            </li>
          ))}
        </ol>

        <div className="driver-card">
          <span className="avatar avatar--medium" aria-hidden="true">
            {getInitials(ride.driverName)}
          </span>
          <div>
            <p className="driver-name">{ride.driverName}</p>
            <p className="driver-rating">
              {rating ? (
                <>
                  <span className="star">★</span> {rating}
                </>
              ) : (
                "Yeni sürücü"
              )}
            </p>
          </div>
        </div>

        {ride.notes && (
          <p className="detail-line">
            <strong>Not:</strong> {ride.notes}
          </p>
        )}
        <p className="detail-line">
          <strong>Ücret:</strong> ücretsiz / nakit paylaşımlı (uygulama içi ödeme yok)
        </p>

        {liveAction && (
          <Button variant={liveAction.variant} onClick={() => navigate(`/rides/${ride.id}/live`)}>
            {liveAction.label}
          </Button>
        )}

        {isMine ? (
          !liveAction && <Button disabled>Bu senin ilanın</Button>
        ) : (
          <>
            {/* Rezervasyon bir sonraki adımda bağlanacak (S06). */}
            <Button disabled>Koltuk İste</Button>
            <p className="field-hint form-hint">Rezervasyon yakında</p>
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
