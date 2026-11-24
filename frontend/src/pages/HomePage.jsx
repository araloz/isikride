import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CircleMarker, Popup } from "react-leaflet";
import { listRides } from "../api/rides.js";
import BaseMap from "../components/BaseMap.jsx";
import FitBounds from "../components/FitBounds.jsx";
import TripCard from "../components/TripCard.jsx";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import Toast from "../components/Toast.jsx";
import { formatDayLabel, formatTime } from "../utils/format.js";

// S03 - Ana sayfa / harita
export default function HomePage() {
  const navigate = useNavigate();
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const closeToast = useCallback(() => setToast(""), []);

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

  const activeCount = rides.filter((ride) => ride.status === "active").length;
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
                {ride.originName} → {ride.destinationName}
                <br />
                <Link to={`/rides/${ride.id}`}>Detayı gör</Link>
              </Popup>
            </CircleMarker>
          ))}
          <FitBounds points={origins} />
        </BaseMap>

        {/* Arama şimdilik sadece görsel; bir sonraki adımlarda S04'e bağlanacak. */}
        <button type="button" className="search-bar" onClick={() => setToast("Arama yakında")}>
          <span aria-hidden="true">⚲</span>
          <span className="search-bar-text">Nereye?</span>
          <span className="search-bar-hint">ör. Kadıköy</span>
        </button>
      </div>

      <section className="sheet">
        <div className="sheet-handle" aria-hidden="true" />
        <h2 className="sheet-title">
          Yaklaşan yolculuklar
          {!loading && !error && <span className="sheet-count"> · {activeCount} aktif</span>}
        </h2>

        {loading && <p className="muted-text">Yolculuklar yükleniyor...</p>}

        {!loading && error && (
          <>
            <ErrorBox message={error} />
            <Button variant="secondary" onClick={loadRides}>
              Tekrar dene
            </Button>
          </>
        )}

        {!loading && !error && rides.length === 0 && (
          <div className="empty-state">
            <p>Henüz yolculuk yok. İlk ilanı sen ver!</p>
            <Button onClick={() => navigate("/rides/new")}>İlan ver</Button>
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

      <Toast message={toast} onClose={closeToast} />
      <BottomNav />
    </div>
  );
}
