import { useTranslation } from "react-i18next";
import Button from "./Button.jsx";
import { formatDistance, formatTime } from "../utils/format.js";

// Yolculuk sürerken: varış tahmini, kalan mesafe, uyarılar.
// Sürücüye ayrıca "Konumumu paylaş" düğmesi.
// tracking: useLiveTracking() sonucu; share: useShareLocation() sonucu (sadece sürücü)
export default function LiveTrackingPanel({ tracking, share }) {
  const { t } = useTranslation();
  const remaining = formatDistance(tracking?.remainingDistanceM);

  return (
    <section className="live-panel" aria-live="polite">
      <div className="live-panel-head">
        <span className="live-dot" aria-hidden="true" />
        <strong>{t("tracking.title")}</strong>
      </div>

      {tracking?.etaAt || remaining ? (
        <div className="live-panel-stats">
          {tracking?.etaAt && (
            <div className="stat">
              <span className="stat-value">{formatTime(tracking.etaAt)}</span>
              <span className="stat-label">{t("tracking.eta")}</span>
            </div>
          )}
          {remaining && (
            <div className="stat">
              <span className="stat-value">{remaining}</span>
              <span className="stat-label">{t("tracking.remaining")}</span>
            </div>
          )}
        </div>
      ) : (
        <p className="muted-text">{t("tracking.waiting")}</p>
      )}

      {tracking?.alerts?.length > 0 && (
        <ul className="live-alerts">
          {tracking.alerts.map((alert) => (
            <li key={alert} className="tag tag--error">⚠️ {t(`tracking.alerts.${alert}`)}</li>
          ))}
        </ul>
      )}

      {share && (
        <div className="live-share">
          {share.sharing ? (
            <>
              <p className="field-hint">📡 {t("tracking.sharing")}</p>
              <Button variant="secondary" onClick={share.stop}>{t("tracking.stopSharing")}</Button>
            </>
          ) : (
            <Button onClick={share.start}>📍 {t("tracking.startSharing")}</Button>
          )}
          {share.error && (
            <p className="field-hint field-hint--error">
              {["denied", "unavailable", "unsupported"].includes(share.error)
                ? t(`tracking.geoErrors.${share.error}`)
                : share.error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
