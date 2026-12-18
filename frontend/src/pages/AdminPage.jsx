import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import * as adminApi from "../api/admin.js";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import Countdown from "../components/Countdown.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import LiveMap from "../components/LiveMap.jsx";
import TripCardSkeleton from "../components/TripCardSkeleton.jsx";
import { showToast } from "../utils/toast.js";
import { useSocketEvent, useSocketReconnect } from "../realtime/socket.js";
import { formatDate, formatDistance, formatTime } from "../utils/format.js";

const TABS = ["overview", "flags", "users", "rides", "requests", "live", "logs"];

// Yönetici paneli (sadece role = "admin"). Backend: /api/admin/*, /api/tracking/live
export default function AdminPage() {
  const { t } = useTranslation();
  // Açık sekme adreste tutulur (/admin?tab=users): telefonun ya da tarayıcının
  // geri tuşu ve üstteki ‹ düğmesi bir önceki sekmeye (ör. Özet'e) döner.
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.includes(searchParams.get("tab")) ? searchParams.get("tab") : "overview";
  function setTab(next) {
    if (next === tab) return;
    setSearchParams(next === "overview" ? {} : { tab: next });
  }
  // Sekmelerin filtreleri burada tutulur ki Özet'teki bir kutuya dokununca
  // ilgili sekme doğru filtreyle açılsın (ör. "Askıdaki hesap" → Kullanıcılar / Askıda).
  const [flagStatus, setFlagStatus] = useState("open");
  const [userFilter, setUserFilter] = useState("all");
  const [rideStatus, setRideStatus] = useState("upcoming");

  function open(target, option) {
    if (target === "flags" && option) setFlagStatus(option);
    if (target === "users" && option) setUserFilter(option);
    if (target === "rides" && option) setRideStatus(option);
    setTab(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="page page--with-nav">
      <header className="top-bar">
        <BackButton />
        <h1 className="top-bar-title">🛡️ {t("admin.title")}</h1>
      </header>

      <div className="tabs tabs--scroll" role="tablist">
        {TABS.map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className="tab"
            onClick={() => setTab(key)}>
            {t(`admin.tabs.${key}`)}
          </button>
        ))}
      </div>

      <section className="sheet sheet--flat admin">
        {tab !== "overview" && (
          <button type="button" className="link-button admin-back" onClick={() => setTab("overview")}>
            ‹ {t("admin.overview.back")}
          </button>
        )}
        {tab === "overview" && <Overview onOpen={open} />}
        {tab === "flags" && <Flags status={flagStatus} setStatus={setFlagStatus} />}
        {tab === "users" && <Users filter={userFilter} setFilter={setUserFilter} />}
        {tab === "rides" && <Rides status={rideStatus} setStatus={setRideStatus} />}
        {tab === "requests" && <Requests />}
        {tab === "live" && <Live />}
        {tab === "logs" && <Logs />}
      </section>

      <BottomNav />
    </div>
  );
}

// Ortak: yükle / hata / tekrar dene
function useLoad(loader, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  function load() {
    setLoading(true);
    setError("");
    loader()
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }
  useEffect(load, deps);
  return { data, error, loading, reload: load };
}

function Status({ loading, error, reload }) {
  const { t } = useTranslation();
  if (loading) return <TripCardSkeleton count={2} label={t("common.loading")} />;
  if (error)
    return (
      <>
        <ErrorBox message={error} />
        <Button variant="secondary" onClick={reload}>{t("common.retry")}</Button>
      </>
    );
  return null;
}

// Özet kutuları: her biri ilgili listeyi açar. alert: sıfırdan büyükse kırmızı vurgulanır.
const OVERVIEW_CARDS = [
  { key: "open_flags", icon: "🚩", target: "flags", option: "open", alert: true },
  { key: "pending_bookings", icon: "⏳", target: "requests" },
  { key: "rides_in_progress", icon: "🚗", target: "live" },
  { key: "upcoming_rides", icon: "📅", target: "rides", option: "upcoming" },
  { key: "rides_done", icon: "🏁", target: "rides", option: "done" },
  { key: "students", icon: "🎓", target: "users", option: "students" },
  { key: "new_students_week", icon: "✨", target: "users", option: "new" },
  { key: "suspended_users", icon: "⛔", target: "users", option: "suspended", alert: true },
  { key: "admins", icon: "🛡️", target: "users", option: "admins" }
];

function Overview({ onOpen }) {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useLoad(adminApi.getStats);
  const logs = useLoad(() => adminApi.listAuditLogs("", 6));
  if (!data && (loading || error)) return <Status loading={loading} error={error} reload={reload} />;
  const worker = data.timeoutWorker;
  // Backend'in eski sürümünde olmayan sayılar gösterilmez.
  const cards = OVERVIEW_CARDS.filter((card) => data.stats[card.key] !== undefined);

  function refresh() {
    reload();
    logs.reload();
  }

  return (
    <>
      <div className="admin-overview-head">
        <p className="field-hint">👆 {t("admin.overview.hint")}</p>
        <button type="button" className="chip-button" onClick={refresh} disabled={loading}>
          ↻ {t("admin.overview.refresh")}
        </button>
      </div>
      <div className="admin-stats">
        {cards.map((card) => {
          const value = data.stats[card.key];
          return (
            <button
              key={card.key}
              type="button"
              className={`stat admin-stat admin-stat--link ${card.alert && value > 0 ? "admin-stat--alert" : ""}`}
              onClick={() => onOpen(card.target, card.option)}
            >
              <span className="admin-stat-icon" aria-hidden="true">{card.icon}</span>
              <span className="stat-value">{value}</span>
              <span className="stat-label">{t(`admin.stats.${card.key}`)}</span>
              <span className="admin-stat-go" aria-hidden="true">›</span>
            </button>
          );
        })}
      </div>
      {worker && (
        <p className="field-hint">
          ⏱️ {worker.lastError ? t("admin.workerError") : t("admin.workerOk")}
          {worker.lastRunAt && ` · ${formatTime(worker.lastRunAt)}`}
        </p>
      )}

      <div className="admin-section-head">
        <h2 className="profile-section-title">{t("admin.overview.recent")}</h2>
        <button type="button" className="link-button" onClick={() => onOpen("logs")}>
          {t("admin.overview.seeAll")} ›
        </button>
      </div>
      {logs.data && logs.data.length > 0 ? (
        <ul className="admin-list admin-logs">
          {logs.data.map((log) => (
            <li key={log.id} className="admin-item">
              <div className="admin-item-head">
                <code>{log.action_type}</code>
                <span className="muted-text">{formatDate(log.created_at)} {formatTime(log.created_at)}</span>
              </div>
              {log.user_name && <p className="muted-text">{log.user_name}</p>}
            </li>
          ))}
        </ul>
      ) : (
        !logs.loading && <p className="muted-text">{t("admin.overview.noLogs")}</p>
      )}
    </>
  );
}

// Yolculuklar: yaklaşan / yolda / tamamlanan / iptal
function Rides({ status, setStatus }) {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useLoad(() => adminApi.listRides(status), [status]);
  return (
    <>
      <div className="chip-row">
        {["upcoming", "in_progress", "done", "cancelled"].map((key) => (
          <button key={key} type="button" className="chip-button" aria-pressed={status === key}
            onClick={() => setStatus(key)}>
            {t(`admin.rides.filters.${key}`)}
          </button>
        ))}
      </div>
      {(loading || error) && <Status loading={loading} error={error} reload={reload} />}
      {data && !loading && data.length === 0 && <p className="muted-text">{t("admin.rides.empty")}</p>}
      {data && !loading && (
        <ul className="admin-list">
          {data.map((ride) => (
            <li key={ride.id} className="admin-item">
              <div className="admin-item-head">
                <Link to={`/rides/${ride.id}`}>
                  <bdi>{ride.origin_name}</bdi> {t("trip.arrow")} <bdi>{ride.destination_name}</bdi>
                </Link>
              </div>
              <p className="muted-text">
                📅 {formatDate(ride.departure_time)} {formatTime(ride.departure_time)}
                {" · "}
                {t("admin.rides.driver")}: <Link to={`/users/${ride.driver_id}`}>{ride.driver_name}</Link>
              </p>
              <div className="pref-chips">
                <span className="tag">
                  💺 {t("admin.rides.seats", { booked: ride.confirmed_seats, total: ride.total_seats })}
                </span>
                {ride.pending_count > 0 && (
                  <span className="tag tag--star">⏳ {t("admin.rides.pending", { count: ride.pending_count })}</span>
                )}
                {ride.status === "full" && <span className="tag">{t("status.full")}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// Sürücünün yanıtını bekleyen koltuk istekleri
function Requests() {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useLoad(adminApi.listPendingBookings);
  if (!data && (loading || error)) return <Status loading={loading} error={error} reload={reload} />;
  if (data.length === 0) return <p className="muted-text">{t("admin.requests.empty")}</p>;
  return (
    <ul className="admin-list">
      {data.map((booking) => (
        <li key={booking.id} className="admin-item">
          <div className="admin-item-head">
            <Link to={`/users/${booking.passenger_id}`}><strong>{booking.passenger_name}</strong></Link>
            <span className="tag">💺 {t("booking.seatsCount", { count: booking.seats_requested })}</span>
          </div>
          <p>
            🚗 <Link to={`/rides/${booking.ride_id}`}>
              <bdi>{booking.origin_name}</bdi> {t("trip.arrow")} <bdi>{booking.destination_name}</bdi>
            </Link>
          </p>
          <p className="muted-text">
            📅 {formatDate(booking.departure_time)} {formatTime(booking.departure_time)}
            {" · "}
            {t("admin.rides.driver")}: <Link to={`/users/${booking.driver_id}`}>{booking.driver_name}</Link>
          </p>
          {booking.pickup_point && <p className="field-hint">📍 {booking.pickup_point}</p>}
          <Countdown until={booking.expires_at} onExpire={reload} />
        </li>
      ))}
    </ul>
  );
}

function Flags({ status, setStatus }) {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useLoad(() => adminApi.listFlags(status), [status]);
  const [busy, setBusy] = useState(null);

  async function close(flag, action) {
    setBusy(flag.id);
    try {
      await adminApi.closeFlag(flag.id, action);
      showToast(t(action === "resolve" ? "admin.flags.resolvedToast" : "admin.flags.dismissedToast"), "success");
      reload();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="chip-row">
        {["open", "resolved", "dismissed", "all"].map((key) => (
          <button key={key} type="button" className="chip-button" aria-pressed={status === key}
            onClick={() => setStatus(key)}>
            {t(`admin.flags.status.${key}`)}
          </button>
        ))}
      </div>
      {(loading || error) && <Status loading={loading} error={error} reload={reload} />}
      {data && !loading && data.length === 0 && <p className="muted-text">{t("admin.flags.empty")}</p>}
      {data && !loading && (
        <ul className="admin-list">
          {data.map((flag) => (
            <li key={flag.id} className="admin-item">
              <div className="admin-item-head">
                <span className="tag tag--error">🚩 {t(`report.reasons.${flag.reason}`)}</span>
                {flag.open_report_count > 1 && (
                  <span className="tag tag--star">{t("admin.flags.reportCount", { count: flag.open_report_count })}</span>
                )}
                <span className="muted-text">{formatDate(flag.created_at)}</span>
              </div>
              {flag.reported_user_name && (
                <p>
                  👤 <Link to={`/users/${flag.reported_user_id}`}>{flag.reported_user_name}</Link>
                  {flag.reported_user_suspended_at && <span className="tag tag--muted"> {t("admin.users.suspended")}</span>}
                </p>
              )}
              {flag.ride_id && (
                <p>
                  🚗 <Link to={`/rides/${flag.ride_id}`}>
                    <bdi>{flag.origin_name}</bdi> {t("trip.arrow")} <bdi>{flag.destination_name}</bdi>
                  </Link>
                </p>
              )}
              {flag.description && <p className="rate-card-comment">“{flag.description}”</p>}
              <p className="field-hint">{t("admin.flags.reporter", { name: flag.reporter_name })}</p>
              {flag.admin_note && <p className="field-hint">📝 {flag.admin_note}</p>}
              {flag.status === "open" ? (
                <div className="request-actions">
                  <button type="button" className="chip-button chip-button--success" disabled={busy === flag.id}
                    onClick={() => close(flag, "resolve")}>
                    {t("admin.flags.resolve")}
                  </button>
                  <button type="button" className="chip-button" disabled={busy === flag.id}
                    onClick={() => close(flag, "dismiss")}>
                    {t("admin.flags.dismiss")}
                  </button>
                </div>
              ) : (
                <span className="tag tag--muted">{t(`admin.flags.status.${flag.status}`)}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const USER_FILTERS = ["all", "students", "admins", "suspended", "flagged", "new"];

function Users({ filter, setFilter }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const { data, error, loading, reload } = useLoad(() => adminApi.listUsers(query, filter), [query, filter]);
  const [suspending, setSuspending] = useState(null); // kullanıcı id
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function suspend(user) {
    if (!reason.trim()) return;
    setBusy(true);
    try {
      await adminApi.suspendUser(user.id, reason.trim());
      showToast(t("admin.users.suspendedToast"), "success");
      setSuspending(null);
      setReason("");
      reload();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function unsuspend(user) {
    setBusy(true);
    try {
      await adminApi.unsuspendUser(user.id);
      showToast(t("admin.users.unsuspendedToast"), "success");
      reload();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="admin-search" onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); }}>
        <div className="field-box">
          <input className="field-input" type="search" placeholder={t("admin.users.search")}
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </form>
      <div className="chip-row">
        {USER_FILTERS.map((key) => (
          <button key={key} type="button" className="chip-button" aria-pressed={filter === key}
            onClick={() => setFilter(key)}>
            {t(`admin.users.filters.${key}`)}
          </button>
        ))}
      </div>
      {(loading || error) && <Status loading={loading} error={error} reload={reload} />}
      {data && !loading && data.length === 0 && <p className="muted-text">{t("admin.users.empty")}</p>}
      {data && !loading && (
        <ul className="admin-list">
          {data.map((user) => (
            <li key={user.id} className="admin-item">
              <div className="admin-item-head">
                <Link to={`/users/${user.id}`}><strong>{user.full_name}</strong></Link>
                {user.role === "admin" && <span className="badge badge--admin">{t("profile.admin")}</span>}
                {user.suspended_at && <span className="tag tag--error">{t("admin.users.suspended")}</span>}
                {user.open_flags > 0 && <span className="tag tag--star">🚩 {user.open_flags}</span>}
              </div>
              <p className="muted-text">{user.student_id || t("register.staff")} · {user.email}</p>
              {user.suspension_reason && <p className="field-hint">📝 {user.suspension_reason}</p>}
              {user.role !== "admin" &&
                (user.suspended_at ? (
                  <button type="button" className="chip-button chip-button--success" disabled={busy}
                    onClick={() => unsuspend(user)}>
                    {t("admin.users.unsuspend")}
                  </button>
                ) : suspending === user.id ? (
                  <div className="admin-suspend">
                    <div className="field-box">
                      <input className="field-input" maxLength={200} autoFocus
                        placeholder={t("admin.users.reason")} value={reason}
                        onChange={(e) => setReason(e.target.value)} />
                    </div>
                    <div className="request-actions">
                      <button type="button" className="chip-button" onClick={() => setSuspending(null)}>
                        {t("profile.cancel")}
                      </button>
                      <button type="button" className="chip-button chip-button--danger"
                        disabled={busy || !reason.trim()} onClick={() => suspend(user)}>
                        {t("admin.users.suspend")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="chip-button chip-button--danger"
                    onClick={() => { setSuspending(user.id); setReason(""); }}>
                    {t("admin.users.suspend")}
                  </button>
                ))}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Live() {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useLoad(adminApi.listLiveRides);
  // WebSocket'ten gelen en yeni konumlar (yolculuk id → son durum). Liste 15 sn'de bir
  // tazelenirken araçlar arada da anında hareket etsin diye listenin üstüne yazılır.
  const [updates, setUpdates] = useState({});
  // Seçili araç: harita onu ortalar ve her yeni konumda takip eder.
  const [selectedId, setSelectedId] = useState(null);
  const [focus, setFocus] = useState(null);

  // 15 sn'de bir tazele (yeni başlayan yolculuklar ve "sinyal yok" uyarısı için yedek)
  useEffect(() => {
    const timer = setInterval(reload, 15000);
    return () => clearInterval(timer);
  }, []);

  useSocketEvent("ride:location", (update) => {
    // Listede olmayan (yeni başlamış) yolculuk: listeyi baştan çek.
    if (data && !data.some((ride) => ride.id === update.rideId)) {
      reload();
      return;
    }
    setUpdates((all) => ({ ...all, [update.rideId]: update }));
    if (update.rideId === selectedId) setFocus({ lat: update.lat, lng: update.lng });
  });

  // Yolculuk başladı / bitti / iptal: listeyi hemen tazele.
  useSocketEvent("ride:status", () => reload());
  useSocketReconnect(reload);

  // Listedeki satır + (daha yeniyse) WebSocket'ten gelen son konum.
  const rides = (data || []).map((ride) => {
    const update = updates[ride.id];
    const isNewer =
      update && (!ride.last_location_at || new Date(update.recordedAt) > new Date(ride.last_location_at));
    if (!isNewer) return ride;
    return {
      ...ride,
      last_lat: update.lat,
      last_lng: update.lng,
      last_location_at: update.recordedAt,
      remaining_distance_m: update.remainingDistanceM,
      eta_at: update.etaAt,
      // "sinyal yok" konum gelince kalkar; diğer uyarılar sunucudan gelir.
      alerts: update.alerts
    };
  });

  const cars = rides
    .filter((ride) => ride.last_lat !== null && ride.last_lng !== null)
    .map((ride) => ({
      id: ride.id,
      lat: Number(ride.last_lat),
      lng: Number(ride.last_lng),
      label: `${ride.driver_name} · ${ride.origin_name} → ${ride.destination_name}`,
      alert: ride.alerts.length > 0,
      selected: ride.id === selectedId
    }));

  // Harita sadece yolculuk listesi değişince sığdırılsın (her konumda zıplamasın).
  const carIdsKey = cars.map((car) => car.id).sort().join(",");
  const fitTo = useMemo(() => cars.map((car) => ({ lat: car.lat, lng: car.lng })), [carIdsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Seçince harita araca gider ve takip eder; aynı araca tekrar dokununca bırakır.
  function select(id) {
    if (id === selectedId) {
      setSelectedId(null);
      return;
    }
    setSelectedId(id);
    const car = cars.find((c) => c.id === id);
    if (car) setFocus({ lat: car.lat, lng: car.lng });
  }

  if (!data && (loading || error)) return <Status loading={loading} error={error} reload={reload} />;
  if (data.length === 0) return <p className="muted-text">{t("admin.live.empty")}</p>;
  return (
    <>
      <div className="admin-live-map">
        <LiveMap cars={cars} fitTo={fitTo} focus={focus} onCarClick={select} height={320} />
      </div>
      <ul className="admin-list">
        {rides.map((ride) => (
          <li
            key={ride.id}
            className={`admin-item ${ride.alerts.length ? "admin-item--alert" : ""} ${
              ride.id === selectedId ? "admin-item--selected" : ""
            }`}
            onClick={(event) => {
              // Bağlantıya (yolculuk detayı, telefon) tıklanınca seçme.
              if (!event.target.closest("a")) select(ride.id);
            }}
          >
            <div className="admin-item-head">
              <Link to={`/rides/${ride.id}`}>
                <bdi>{ride.origin_name}</bdi> {t("trip.arrow")} <bdi>{ride.destination_name}</bdi>
              </Link>
            </div>
            <p className="muted-text">
              {ride.driver_name}
              {ride.car_plate && <span className="plate">{ride.car_plate}</span>}
              {" · "}{t("admin.live.passengers", { count: ride.passenger_count })}
            </p>
            <p className="muted-text">
              {ride.eta_at && `${t("tracking.eta")}: ${formatTime(ride.eta_at)}`}
              {ride.remaining_distance_m !== null && ` · ${formatDistance(Number(ride.remaining_distance_m))}`}
            </p>
            {ride.alerts.length > 0 && (
              <div className="pref-chips">
                {ride.alerts.map((a) => (
                  <span key={a} className="tag tag--error">⚠️ {t(`tracking.alerts.${a}`)}</span>
                ))}
              </div>
            )}
            {ride.driver_phone && <a href={`tel:${ride.driver_phone}`}>📞 {ride.driver_phone}</a>}
          </li>
        ))}
      </ul>
    </>
  );
}

function Logs() {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useLoad(() => adminApi.listAuditLogs("", 100));
  if (loading || error) return <Status loading={loading} error={error} reload={reload} />;
  return (
    <ul className="admin-list admin-logs">
      {data.map((log) => (
        <li key={log.id} className="admin-item">
          <div className="admin-item-head">
            <code>{log.action_type}</code>
            <span className="muted-text">{formatDate(log.created_at)} {formatTime(log.created_at)}</span>
          </div>
          {log.user_name && <p className="muted-text">{log.user_name} · {log.user_email}</p>}
        </li>
      ))}
    </ul>
  );
}
