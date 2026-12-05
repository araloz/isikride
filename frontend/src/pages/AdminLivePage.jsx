import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { getLiveRides } from "../api/tracking.js";
import { useSocketEvent, useSocketReconnect } from "../realtime/socket.js";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import LiveMap from "../components/LiveMap.jsx";
import { ALERT_LABELS, LIVE_LIST_REFRESH_MS, SIGNAL_LOST_SECONDS } from "../utils/constants.js";
import { formatAgo, formatDistance, formatTime } from "../utils/format.js";

// Admin - yoldaki bütün yolculukların canlı haritası.
// Konumlar WebSocket'le anında gelir; liste ayrıca 30 sn'de bir yenilenir (yeni başlayan
// yolculuklar ve "sinyal yok" durumu için yedek).
export default function AdminLivePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [focus, setFocus] = useState(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(() => {
    return getLiveRides()
      .then((list) => {
        setRides(list);
        setError("");
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!isAdmin) return undefined;
    load();
    const timer = setInterval(load, LIVE_LIST_REFRESH_MS);
    const clock = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [isAdmin, load]);

  useSocketEvent("ride:location", (update) => {
    if (!rides.some((ride) => ride.id === update.rideId)) {
      // Listede olmayan (yeni başlamış) yolculuk: listeyi baştan çek.
      load();
      return;
    }
    setRides((list) =>
      list.map((ride) =>
        ride.id === update.rideId
          ? {
              ...ride,
              lastLat: update.lat,
              lastLng: update.lng,
              lastLocationAt: update.recordedAt,
              remainingDistanceM: update.remainingDistanceM,
              etaAt: update.etaAt,
              alerts: update.alerts
            }
          : ride
      )
    );
    // Seçili araç takip edilir: her yeni konumda harita onu ortalar.
    if (update.rideId === selectedId) setFocus({ lat: update.lat, lng: update.lng });
    setNow(Date.now());
  });

  useSocketEvent("ride:status", (update) => {
    if (update.status === "in_progress") load();
    else setRides((list) => list.filter((ride) => ride.id !== update.rideId));
  });

  useSocketReconnect(load);

  // "Sinyal yok"u tarayıcıda da hesapla: konum gelmeyince sunucudan olay da gelmez.
  const withAlerts = useMemo(
    () =>
      rides
        .map((ride) => {
          const seconds = ride.lastLocationAt
            ? (now - new Date(ride.lastLocationAt).getTime()) / 1000
            : Infinity;
          const alerts = ride.alerts.filter((a) => a !== "signal_lost");
          if (seconds > SIGNAL_LOST_SECONDS) alerts.push("signal_lost");
          return { ...ride, alerts };
        })
        // Uyarısı olanlar en üstte.
        .sort((a, b) => b.alerts.length - a.alerts.length),
    [rides, now]
  );

  const located = withAlerts.filter((ride) => ride.lastLat !== null && ride.lastLng !== null);
  const cars = located.map((ride) => ({
    id: ride.id,
    lat: ride.lastLat,
    lng: ride.lastLng,
    label: `${ride.driverName} · ${ride.originName} → ${ride.destinationName}`,
    alert: ride.alerts.length > 0,
    selected: ride.id === selectedId
  }));

  // Harita sadece yolculuk listesi değişince sığdırılsın (her konumda değil).
  const rideIdsKey = located.map((ride) => ride.id).sort().join(",");
  const fitTo = useMemo(
    () => located.map((ride) => ({ lat: ride.lastLat, lng: ride.lastLng })),
    [rideIdsKey] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Seçince harita araca gider ve onu takip eder; aynı yolculuğa tekrar tıklayınca bırakır.
  function selectRide(id) {
    if (id === selectedId) {
      setSelectedId(null);
      return;
    }
    setSelectedId(id);
    const ride = rides.find((r) => r.id === id);
    if (ride && ride.lastLat !== null) setFocus({ lat: ride.lastLat, lng: ride.lastLng });
    document.getElementById(`live-ride-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  if (!isAdmin) return <Navigate to="/" replace />;

  const alertCount = withAlerts.filter((ride) => ride.alerts.length > 0).length;

  return (
    <div className="page page--with-nav">
      <div className="detail-map live-map">
        <LiveMap cars={cars} fitTo={fitTo} focus={focus} onCarClick={selectRide} height="50vh" />
        <BackButton className="back-button--floating" />
      </div>

      <main className="form-card detail-card">
        <div className="detail-summary">
          <div>
            <p className="live-route-name">Canlı yolculuk takibi</p>
            <p className="detail-day">
              {withAlerts.length} yolculuk yolda
              {alertCount > 0 && ` · ${alertCount} uyarı`}
              {selectedId && " · seçili araç takip ediliyor"}
            </p>
          </div>
          <span className="tag tag--success">
            <span className="live-dot" aria-hidden="true" />
            Canlı
          </span>
        </div>

        <ErrorBox message={error} />

        {loading && <p className="muted-text">Yükleniyor...</p>}
        {!loading && withAlerts.length === 0 && (
          <p className="muted-text">Şu an yolda olan yolculuk yok.</p>
        )}

        <ul className="live-list">
          {withAlerts.map((ride) => (
            <li
              key={ride.id}
              id={`live-ride-${ride.id}`}
              className={`live-item ${ride.id === selectedId ? "live-item--selected" : ""} ${
                ride.alerts.length > 0 ? "live-item--alert" : ""
              }`}
            >
              <button type="button" className="live-item-main" onClick={() => selectRide(ride.id)}>
                <span className="live-item-title">
                  {ride.originName} → {ride.destinationName}
                </span>
                <span className="live-item-meta">
                  {ride.driverName}
                  {ride.car && ` · ${ride.car}`}
                  {ride.carPlate && ` · ${ride.carPlate}`} · {ride.passengerCount} yolcu
                </span>
                <span className="live-item-meta">
                  Kalan {formatDistance(ride.remainingDistanceM)} · Varış{" "}
                  {ride.etaAt ? formatTime(ride.etaAt) : "-"} · Son konum {formatAgo(ride.lastLocationAt, now)}
                </span>
                {ride.alerts.length > 0 && (
                  <span className="live-alerts">
                    {ride.alerts.map((alert) => (
                      <span key={alert} className="tag tag--error">
                        ⚠ {ALERT_LABELS[alert] || alert}
                      </span>
                    ))}
                  </span>
                )}
              </button>
              <Link className="live-item-link" to={`/rides/${ride.id}/live`}>
                İzle ›
              </Link>
            </li>
          ))}
        </ul>
      </main>

      <BottomNav />
    </div>
  );
}
