import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { minutesUntil } from "../utils/format.js";

// "Sürücünün yanıt vermesi için 23 dk kaldı" — her 30 sn'de bir güncellenir.
// Süre bitince onExpire çağrılır (backend isteği 15 sn içinde "timeout_cancelled" yapar).
export default function Countdown({ until, labelKey = "booking.timeLeft", onExpire }) {
  const { t } = useTranslation();
  const [minutes, setMinutes] = useState(() => minutesUntil(until));

  useEffect(() => {
    const timer = setInterval(() => {
      const left = minutesUntil(until);
      setMinutes(left);
      if (left === 0 && onExpire) {
        clearInterval(timer);
        setTimeout(onExpire, 16000);
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [until]);

  if (minutes === null) return null;
  return (
    <span className="countdown">
      ⏳ {minutes > 0 ? t(labelKey, { count: minutes }) : t("booking.expiring")}
    </span>
  );
}
