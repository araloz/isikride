import { useState } from "react";
import { useTranslation } from "react-i18next";
import { changeRideStatus } from "../api/rides.js";
import Button from "./Button.jsx";
import ErrorBox from "./ErrorBox.jsx";
import { showToast } from "../utils/toast.js";
import { RIDE_START_WINDOW_MINUTES } from "../utils/constants.js";

// Sürücünün yolculuk düğmeleri (backend: utils/rideTransitions.js):
//   active/full → Başlat (kalkışa ≤30 dk kala) | İptal et
//   in_progress → Yolculuğu bitir
export default function RideActions({ ride, pendingCount = 0, onChange }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(null); // "cancel" | "start"

  async function run(action) {
    setBusy(action);
    setError("");
    try {
      const result = await changeRideStatus(ride.id, action);
      showToast(t(`rideActions.done.${action}`, { count: result.affectedBookings }), "success");
      setConfirming(null);
      onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  }

  // Başlatma penceresi: kalkış ± RIDE_START_WINDOW_MINUTES dakika.
  const departureMs = new Date(ride.departureTime).getTime();
  const tooEarly = Date.now() < departureMs - RIDE_START_WINDOW_MINUTES * 60000;
  const tooLate = Date.now() > departureMs + RIDE_START_WINDOW_MINUTES * 60000;
  const canStartNow = !tooEarly && !tooLate;

  if (ride.status === "in_progress") {
    return (
      <div className="ride-actions">
        <ErrorBox message={error} />
        <Button loading={busy === "finish"} onClick={() => run("finish")}>
          🏁 {t("rideActions.finish")}
        </Button>
      </div>
    );
  }

  if (ride.status !== "active" && ride.status !== "full") return null;

  if (confirming) {
    const key = confirming === "cancel" ? "confirmCancel" : "confirmStart";
    return (
      <div className="ride-actions ride-actions--confirm">
        <p>{t(`rideActions.${key}`, { count: pendingCount })}</p>
        <ErrorBox message={error} />
        <div className="profile-edit-actions">
          <Button variant="secondary" onClick={() => setConfirming(null)}>{t("rideActions.back")}</Button>
          <Button
            variant={confirming === "cancel" ? "outline" : "primary"}
            loading={busy === confirming}
            onClick={() => run(confirming)}
          >
            {t(`rideActions.${confirming === "cancel" ? "cancelYes" : "start"}`)}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="ride-actions">
      <ErrorBox message={error} />
      <Button
        disabled={!canStartNow}
        onClick={() => (pendingCount > 0 ? setConfirming("start") : run("start"))}
        loading={busy === "start"}
      >
        🚗 {t("rideActions.start")}
      </Button>
      {tooEarly && (
        <p className="field-hint">{t("rideActions.startHint", { minutes: RIDE_START_WINDOW_MINUTES })}</p>
      )}
      {tooLate && (
        <p className="field-hint field-hint--error">{t("rideActions.startTooLate", { minutes: RIDE_START_WINDOW_MINUTES })}</p>
      )}
      <Button variant="outline" onClick={() => setConfirming("cancel")}>
        {t("rideActions.cancel")}
      </Button>
    </div>
  );
}
