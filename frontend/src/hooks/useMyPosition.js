import { useEffect, useState } from "react";

// Kullanıcının kendi konumu, SADECE kendi haritasında göstermek için (sunucuya gönderilmez).
// enabled true olunca tarayıcı konum izni ister ve konum değiştikçe günceller.
// → { position: [lat, lng] | null, error: "" | "denied" | "unavailable" | "unsupported" }
export function useMyPosition(enabled) {
  const [position, setPosition] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) {
      setPosition(null);
      setError("");
      return undefined;
    }
    if (!("geolocation" in navigator)) {
      setError("unsupported");
      return undefined;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setError("");
        setPosition([pos.coords.latitude, pos.coords.longitude]);
      },
      (err) => setError(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable"),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [enabled]);

  return { position, error };
}
