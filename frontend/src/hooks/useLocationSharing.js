import { useEffect, useRef, useState } from "react";
import { sendLocation } from "../api/tracking.js";
import { LOCATION_SEND_INTERVAL_MS } from "../utils/constants.js";

// Sürücünün telefon/bilgisayar konumunu yolculuk boyunca backend'e gönderir.
//
// Neden hem watchPosition hem setInterval?
//   watchPosition sadece konum DEĞİŞİNCE haber verir. Araç ışıkta dururken de düzenli
//   konum gitmeli; yoksa backend "sinyal yok" sanar ve "uzun süre durma"yı göremez.
//   Bu yüzden en son konumu saklıyor, her LOCATION_SEND_INTERVAL_MS'de onu gönderiyoruz.
//
// Dönen: { sharing, lastSentAt, error }
export default function useLocationSharing(rideId, enabled, { onRideNotInProgress } = {}) {
  const [sharing, setSharing] = useState(false);
  const [lastSentAt, setLastSentAt] = useState(null);
  const [error, setError] = useState("");
  const latest = useRef(null);
  const stopCallback = useRef(onRideNotInProgress);
  stopCallback.current = onRideNotInProgress;

  useEffect(() => {
    if (!enabled) {
      setSharing(false);
      return undefined;
    }
    if (!("geolocation" in navigator)) {
      setError("Bu tarayıcı konum paylaşmayı desteklemiyor.");
      return undefined;
    }

    setError("");
    setSharing(true);
    latest.current = null;

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        latest.current = position.coords;
        setError("");
      },
      (err) => {
        setError(
          err.code === err.PERMISSION_DENIED
            ? "Konum izni verilmedi. Tarayıcı ayarlarından bu siteye konum izni ver."
            : "Konum alınamadı. GPS/konum servisini kontrol et."
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );

    let busy = false;
    async function sendLatest() {
      const coords = latest.current;
      if (!coords || busy) return;
      busy = true;
      try {
        await sendLocation(rideId, {
          lat: coords.latitude,
          lng: coords.longitude,
          // Tarayıcı hızı m/sn verir (yoksa null); backend km/sa bekler, yoksa hiç gönderme.
          speedKmh:
            typeof coords.speed === "number" ? Math.min(300, Math.round(coords.speed * 3.6)) : undefined,
          accuracyM:
            typeof coords.accuracy === "number" ? Math.min(10000, Math.round(coords.accuracy)) : undefined
        });
        setLastSentAt(new Date());
      } catch (err) {
        if (err.status === 409) {
          // Yolculuk bitti / başlamadı: göndermeyi bırak.
          stopCallback.current?.();
        } else if (err.status !== 429) {
          setError(err.message);
        }
      } finally {
        busy = false;
      }
    }

    const timer = setInterval(sendLatest, LOCATION_SEND_INTERVAL_MS);
    // İlk konum gelir gelmez göndermek için kısa bir gecikmeyle bir kez dene.
    const firstTry = setTimeout(sendLatest, 1500);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(timer);
      clearTimeout(firstTry);
      setSharing(false);
    };
  }, [rideId, enabled]);

  return { sharing, lastSentAt, error };
}
