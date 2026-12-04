import { useEffect, useRef, useState } from "react";
import {
  getTracking,
  sendLocation,
  LOCATION_SEND_INTERVAL_MS,
  TRACKING_POLL_INTERVAL_MS
} from "../api/tracking.js";

// Katılımcılar (sürücü, onaylı yolcu) için canlı takip verisini düzenli aralıklarla çeker.
// enabled false ise hiç istek atmaz. → tracking (null olabilir)
export function useLiveTracking(rideId, enabled, live) {
  const [tracking, setTracking] = useState(null);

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
  }, [rideId, enabled, live]);

  return tracking;
}

// Sürücü: "Konumumu paylaş" açıkken telefonun GPS konumunu backend'e gönderir.
// → { sharing, start, stop, error, lastResult }
export function useShareLocation(rideId) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState("");
  const [lastResult, setLastResult] = useState(null);
  const watchId = useRef(null);
  const lastSent = useRef(0);

  function stop() {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setSharing(false);
  }

  function start() {
    if (!("geolocation" in navigator)) {
      setError("unsupported");
      return;
    }
    setError("");
    setSharing(true);
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastSent.current < LOCATION_SEND_INTERVAL_MS) return;
        lastSent.current = now;
        const { latitude, longitude, speed, accuracy } = pos.coords;
        sendLocation(rideId, {
          lat: latitude,
          lng: longitude,
          // speed m/s gelir → km/s
          speedKmh: speed === null ? undefined : speed * 3.6,
          accuracyM: accuracy
        })
          .then(setLastResult)
          .catch((err) => {
            // Yolculuk bittiyse ya da iptal olduysa paylaşımı durdur.
            if (err.code === "RIDE_NOT_IN_PROGRESS") stop();
            else if (err.code !== "LOCATION_TOO_FREQUENT") setError(err.message);
          });
      },
      (err) => {
        setError(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
        stop();
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
  }

  useEffect(() => stop, [rideId]);

  return { sharing, start, stop, error, lastResult };
}
