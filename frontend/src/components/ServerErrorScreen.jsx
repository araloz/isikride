import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "./Button.jsx";
import { getHealth } from "../api/health.js";

// Açılışta backend'e ulaşılamazsa gösterilir. Oturum kapatılmaz;
// "Tekrar dene" aynı token ile kullanıcıyı yeniden yüklemeyi dener.
// GET /api/health ile sorunun sunucuda mı veritabanında mı olduğunu da gösterir.
export default function ServerErrorScreen({ onRetry }) {
  const { t } = useTranslation();
  // "checking" | "server_down" | "db_down" | "unknown"
  const [cause, setCause] = useState("checking");

  useEffect(() => {
    let cancelled = false;
    getHealth()
      .then((health) => {
        if (cancelled) return;
        setCause(health?.status === "degraded" ? "db_down" : "unknown");
      })
      .catch(() => {
        if (!cancelled) setCause("server_down");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  let text = t("server.generic");
  if (cause === "db_down") text = t("server.dbDown");
  else if (cause === "server_down") text = t("server.serverDown");

  return (
    <div className="center-screen">
      <div className="center-screen-icon" aria-hidden="true">⚠</div>
      <h1 className="center-screen-title">{t("server.title")}</h1>
      <p className="center-screen-text">{text}</p>
      <Button onClick={onRetry}>{t("common.retry")}</Button>
    </div>
  );
}
