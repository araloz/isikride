import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { getTracking } from "../api/tracking.js";
import { finishRide, startRide } from "../api/rides.js";
import { useSocketEvent, useSocketReconnect } from "../realtime/socket.js";
import useLocationSharing from "../hooks/useLocationSharing.js";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import LiveMap from "../components/LiveMap.jsx";
import { ALERT_LABELS, RIDE_STATUS_LABELS, SIGNAL_LOST_SECONDS } from "../utils/constants.js";
import { formatAgo, formatDistance, formatTime } from "../utils/format.js";

// S08 - Canlı yolculuk takibi.
// Görebilenler: sürücü, onaylı yolcular, admin (backend kontrol ediyor).
// Sürücü bu ekrandan yolculuğu başlatır, konumunu paylaşır ve yolculuğu bitirir.
export default function LiveTripPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [ride, setRide] = useState(null);
  const [trail, setTrail] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null); // { status, message }
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [focus, setFocus] = useState(null);
  const [shareWanted, setShareWanted] = useState(true);

  const load = useCallback(() => {
    return getTracking(id)
      .then(({ ride: tracked, trail: points }) => {
        setRide(tracked);
        setTrail(points);
        setLoadError(null);
      })
      .catch((err) => setLoadError({ status: err.status, message: err.message }))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  // "12 sn önce" yazısı ve "sinyal yok" kontrolü için saat.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  // Sürücünün yeni konumu anında gelir.
  useSocketEvent("ride:location", (update) => {
    if (update.rideId !== id) return;
    // İlk konumda backend planlanan rotayı yeni hesapladı: çizgiyi almak için tekrar çek.
    if (ride && ride.route.length === 0) load();
    setTrail((points) => [...points, { lat: update.lat, lng: update.lng, at: update.recordedAt }]);
    setRide((current) => {
      if (!current) return current;
      return {
        ...current,
        lastLat: update.lat,
        lastLng: update.lng,
        lastLocationAt: update.recordedAt,
        remainingDistanceM: update.remainingDistanceM,
        etaAt: update.etaAt,
        alerts: update.alerts
      };
    });
    setNow(Date.now());
  });

  useSocketEvent("ride:status", (update) => {
    if (update.rideId !== id) return;
    setRide((current) => (current ? { ...current, status: update.status } : current));
  });

  // Bağlantı koptu ve geri geldiyse kaçan konumları tamamla.
  useSocketReconnect(load);

  const isDriver = Boolean(ride && user && ride.driverId === user.id);
  const inProgress = ride?.status === "in_progress";

  const location = useLocationSharing(id, isDriver && inProgress && shareWanted, {
    onRideNotInProgress: load
  });

  // Harita ilk açılışta rotaya (yoksa kalkış-varışa) sığsın. Araç hareket ettikçe
  // harita zıplamasın diye araç konumu bu listeye girmiyor.
  const fitTo = useMemo(() => {
    if (!ride) return [];
    if (ride.route.length > 1) {
      const [first, last] = [ride.route[0], ride.route[ride.route.length - 1]];
      const lats = ride.route.map((p) => p[0]);
      const lngs = ride.route.map((p) => p[1]);
      return [
        { lat: Math.min(...lats), lng: Math.min(...lngs) },
        { lat: Math.max(...lats), lng: Math.max(...lngs) },
        { lat: first[0], lng: first[1] },
        { lat: last[0], lng: last[1] }
      ];
    }
    return [
      { lat: ride.originLat, lng: ride.originLng },
      { lat: ride.destinationLat, lng: ride.destinationLng }
    ];
    // (FitBounds koordinatlardan anahtar üretir: aynı noktalar gelirse harita yeniden oynamaz.)
  }, [ride]);

  async function handleStart() {
    setBusy(true);
    setActionError("");
    try {
      await startRide(id);
      setShareWanted(true);
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleFinish() {
    setBusy(true);
    setActionError("");
    try {
      await finishRide(id);
      await load();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="page page--with-nav">
        <p className="muted-text page-message">Canlı takip yükleniyor...</p>
        <BottomNav />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page page--with-nav">
        <div className="center-screen">
          <h1 className="center-screen-title">
            {loadError.status === 403 && "Bu yolculuğu takip edemezsin"}
            {loadError.status === 404 && "Yolculuk bulunamadı"}
            {loadError.status !== 403 && loadError.status !== 404 && "Bir sorun oluştu"}
          </h1>
          <p className="center-screen-text">
            {loadError.status === 403
              ? "Canlı konumu sadece sürücü, onaylı yolcular ve yöneticiler görebilir."
              : loadError.message}
          </p>
          <Link to="/">Ana sayfaya dön</Link>
        </div>
        <BottomNav />
      </div>
    );
  }

  const hasPosition = ride.lastLat !== null && ride.lastLng !== null;
  const secondsSinceLast = ride.lastLocationAt
    ? (now - new Date(ride.lastLocationAt).getTime()) / 1000
    : Infinity;
  const signalLost = inProgress && secondsSinceLast > SIGNAL_LOST_SECONDS;
  const alerts = inProgress
    ? [...ride.alerts.filter((a) => a !== "signal_lost"), ...(signalLost ? ["signal_lost"] : [])]
    : [];

  const endpoints = [
    { name: ride.originName, lat: ride.originLat, lng: ride.originLng, type: "origin" },
    { name: ride.destinationName, lat: ride.destinationLat, lng: ride.destinationLng, type: "destination" }
  ];
  const cars = hasPosition
    ? [{ id: ride.id, lat: ride.lastLat, lng: ride.lastLng, label: "Araç burada", alert: alerts.length > 0 }]
    : [];

  return (
    <div className="page page--with-nav">
      <div className="detail-map live-map">
        <LiveMap
          route={ride.route}
          trail={trail}
          endpoints={endpoints}
          cars={cars}
          fitTo={fitTo}
          focus={focus}
          height="58vh"
        />
        <BackButton className="back-button--floating" />
        {hasPosition && (
          <button
            type="button"
            className="map-fab"
            onClick={() => setFocus({ lat: ride.lastLat, lng: ride.lastLng })}
          >
            Araca git
          </button>
        )}
      </div>

      <main className="form-card detail-card">
        <div className="detail-summary">
          <div>
            <p className="live-route-name">
              {ride.originName} → {ride.destinationName}
            </p>
            <p className="detail-day">Kalkış {formatTime(ride.departureTime)}</p>
          </div>
          <span className={`tag ${inProgress ? "tag--success" : ""}`}>
            {inProgress && <span className="live-dot" aria-hidden="true" />}
            {RIDE_STATUS_LABELS[ride.status] || ride.status}
          </span>
        </div>

        {inProgress && (
          <div className="live-stats">
            <div className="stat">
              <span className="stat-value">{ride.etaAt ? formatTime(ride.etaAt) : "-"}</span>
              <span className="stat-label">Tahmini varış</span>
            </div>
            <div className="stat">
              <span className="stat-value">{formatDistance(ride.remainingDistanceM)}</span>
              <span className="stat-label">Kalan yol</span>
            </div>
            <div className="stat">
              <span className="stat-value stat-value--small">{formatAgo(ride.lastLocationAt, now)}</span>
              <span className="stat-label">Son konum</span>
            </div>
          </div>
        )}

        {alerts.length > 0 && (
          <div className="live-alerts">
            {alerts.map((alert) => (
              <span key={alert} className="tag tag--error">
                ⚠ {ALERT_LABELS[alert] || alert}
              </span>
            ))}
          </div>
        )}

        {!inProgress && ride.status !== "done" && ride.status !== "cancelled" && (
          <p className="detail-line muted-text">
            Yolculuk henüz başlamadı. Sürücü başlatınca aracın konumu burada canlı görünecek.
          </p>
        )}
        {ride.status === "done" && (
          <p className="detail-line muted-text">Yolculuk tamamlandı. Haritada gidilen yol görünüyor.</p>
        )}

        {(ride.route.length > 1 || trail.length > 1) && (
          <ul className="live-legend">
            <li><span className="live-legend-line live-legend-line--route" />Planlanan rota</li>
            <li><span className="live-legend-line live-legend-line--trail" />Gidilen yol</li>
          </ul>
        )}

        <ErrorBox message={actionError} />

        {isDriver && (ride.status === "active" || ride.status === "full") && (
          <Button onClick={handleStart} loading={busy}>
            Yolculuğu başlat
          </Button>
        )}

        {isDriver && inProgress && (
          <>
            <div className="share-box">
              <span className={`live-dot ${location.sharing ? "" : "live-dot--off"}`} aria-hidden="true" />
              <div>
                <p className="share-title">
                  {location.sharing ? "Konumun paylaşılıyor" : "Konum paylaşımı kapalı"}
                </p>
                <p className="field-hint">
                  {location.sharing
                    ? `Son gönderim: ${formatAgo(location.lastSentAt, now)}`
                    : "Yolcuların seni haritada göremez."}
                </p>
              </div>
              <button type="button" className="link-button" onClick={() => setShareWanted((v) => !v)}>
                {shareWanted ? "Durdur" : "Paylaş"}
              </button>
            </div>
            <ErrorBox message={location.error} />
            <Button variant="outline" onClick={handleFinish} loading={busy}>
              Yolculuğu bitir
            </Button>
          </>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
