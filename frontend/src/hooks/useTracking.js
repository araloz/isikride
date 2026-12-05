import { useEffect, useRef, useState } from "react";
import {
  getTracking,
  sendLocation,
  LOCATION_SEND_INTERVAL_MS,
  TRACKING_POLL_INTERVAL_MS
} from "../api/tracking.js";
import { useSocketEvent, useSocketReconnect } from "../realtime/socket.js";

// Katılımcılar (sürücü, onaylı yolcu) için canlı takip verisi.
// Yeni konumlar WebSocket'ten ANINDA gelir ("ride:location"); ayrıca yedek olarak
// TRACKING_POLL_INTERVAL_MS'de bir sunucuya sorulur ("sinyal yok" uyarısı da böyle güncellenir).
// enabled false ise hiç istek atmaz. → tracking (null olabilir)
export function useLiveTracking(rideId, enabled, live) {
  const [tracking, setTracking] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    if (!enabled) {
      setTracking(null);
      return undefined;
    }
    let stopped = false;
    function load() {
      getTracking(rideId)
        .then((data) => !stopped && setTracking(data))
        .catch(() => {});
    }
    load();
    // Sadece yolculuk sürerken tekrar tekrar sor.
    const timer = live ? setInterval(load, TRACKING_POLL_INTERVAL_MS) : null;
    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
    };
  }, [rideId, enabled, live, reloadKey]);

  // Sürücünün yeni konumu: haritayı ve paneli beklemeden güncelle.
  useSocketEvent("ride:location", (update) => {
    if (!enabled || update.rideId !== rideId) return;
    // İlk konumda backend planlanan rotayı yeni hesapladı: rota çizgisi için baştan çek.
    if (!tracking || tracking.route.length === 0) {
      reload();
      return;
    }
    setTracking((current) =>
      current && {
        ...current,
        lastPosition: [update.lat, update.lng],
        lastLocationAt: update.recordedAt,
        remainingDistanceM: update.remainingDistanceM,
        etaAt: update.etaAt,
        alerts: update.alerts,
        trail: [...current.trail, [update.lat, update.lng]]
      }
    );
  });

  // İnternet gidip geldiyse kaçan konumları tamamla.
  useSocketReconnect(() => enabled && reload());

  return tracking;
}

// Sürücü: "Konumumu paylaş" açıkken telefonun GPS konumunu backend'e gönderir.
// watchPosition sadece konum DEĞİŞİNCE haber verir; araç ışıkta dururken de konum
// gitmeli (yoksa backend "sinyal yok" sanar, "uzun süre durma"yı göremez). Bu yüzden
// en son konumu saklayıp her LOCATION_SEND_INTERVAL_MS'de onu gönderiyoruz.
// → { sharing, start, stop, error, lastResult }
export function useShareLocation(rideId) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [lastResult, setLastResult] = useState(null);
  const watchId = useRef(null);
  const timer = useRef(null);
  const latest = useRef(null);
  const busy = useRef(false);

  function stop() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    if (timer.current !== null) clearInterval(timer.current);
    watchId.current = null;
    timer.current = null;
    latest.current = null;
    setSharing(false);
  }

  function sendLatest() {
    const coords = latest.current;
    if (!coords || busy.current) return;
    busy.current = true;
    const { latitude, longitude, speed, accuracy } = coords;
    sendLocation(rideId, {
      lat: latitude,
      lng: longitude,
      // speed m/s gelir → km/sa
      speedKmh: speed === null ? undefined : speed * 3.6,
      accuracyM: accuracy === null ? undefined : Math.round(accuracy)
    })
      .then(setLastResult)
      .catch((err) => {
        // Yolculuk bittiyse ya da iptal olduysa paylaşımı durdur.
        if (err.code === "RIDE_NOT_IN_PROGRESS") stop();
        else if (err.code !== "LOCATION_TOO_FREQUENT") setError(err.message);
      })
      .finally(() => {
        busy.current = false;
      });
  }

  function start() {
    if (!("geolocation" in navigator)) {
      setError("unsupported");
      return;
    }
    if (watchId.current !== null) return;
    setError("");
    setSharing(true);
    let first = true;
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        latest.current = pos.coords;
        // İlk konumu beklemeden gönder; sonrası zamanlayıcıyla.
        if (first) {
          first = false;
          sendLatest();
        }
      },
      (err) => {
        setError(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
        stop();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    timer.current = setInterval(sendLatest, LOCATION_SEND_INTERVAL_MS);
  }

  useEffect(() => stop, [rideId]);

  return { sharing, start, stop, error, lastResult };
}
