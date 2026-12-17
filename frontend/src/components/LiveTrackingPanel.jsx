import { useTranslation } from "react-i18next";
import Button from "./Button.jsx";
import { formatDistance, formatTime } from "../utils/format.js";

// Yolculuk sürerken: varış tahmini, kalan mesafe, uyarılar.
// Sürücüye ayrıca "Konumumu paylaş" düğmesi.
// Yolcuya "Konumumu haritada göster" düğmesi (konum sadece kendi ekranında, kimseye gitmez).
// tracking: useLiveTracking() sonucu; share: useShareLocation() sonucu (sadece sürücü)
// myLocation: { on, toggle, error, found } (sadece yolcu)
export default function LiveTrackingPanel({ tracking, share, myLocation }) {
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

      {myLocation && (
        <div className="live-share">
          <Button variant={myLocation.on ? "secondary" : "primary"} onClick={myLocation.toggle}>
            📍 {t(myLocation.on ? "tracking.hideMe" : "tracking.showMe")}
          </Button>
          {myLocation.on && !myLocation.error && (
            <p className="field-hint">{t(myLocation.found ? "tracking.meHint" : "tracking.meLocating")}</p>
          )}
          {myLocation.on && myLocation.error && (
            <p className="field-hint field-hint--error">{t(`tracking.geoErrors.${myLocation.error}`)}</p>
          )}
        </div>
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
