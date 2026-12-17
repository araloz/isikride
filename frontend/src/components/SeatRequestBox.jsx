import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext.jsx";
import {
  MAX_BOOKING_NOTES_LENGTH,
  MAX_PICKUP_LENGTH,
  requestSeat,
  respondToBooking
} from "../api/bookings.js";
import Button from "./Button.jsx";
import ErrorBox from "./ErrorBox.jsx";
import SeatStepper from "./SeatStepper.jsx";
import BookingStatusTag from "./BookingStatusTag.jsx";
import Countdown from "./Countdown.jsx";
import PreferenceTags from "./PreferenceTags.jsx";
import { showToast } from "../utils/toast.js";

// Yolcu tarafı: koltuk iste ya da mevcut isteğin durumunu gör / iptal et.
// myBooking: bu yolculuk için kullanıcının en son isteği (yoksa null)
// canRequest: ilan şu an koltuk isteğine açık mı
export default function SeatRequestBox({ ride, myBooking, canRequest, onChange }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [seats, setSeats] = useState(1);
  const [pickupPoint, setPickupPoint] = useState("");
  const [notes, setNotes] = useState("");
  const [showExtras, setShowExtras] = useState(false);
  // Ücretli ilanda "ödeme elden yapılır" uyarısı onaylanmadan istek gönderilemez.
  const [costAck, setCostAck] = useState(false);
  const isPaid = ride.costType === "paid";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action, successMessage) {
    setBusy(true);
    setError("");
    try {
      await action();
      showToast(successMessage, "success");
      onChange();
    } catch (err) {
      setError(err.message);
      // Koltuklar başkası tarafından alındıysa ilanı tazele.
      if (err.code === "SEATS_UNAVAILABLE" || err.code === "RIDE_NOT_BOOKABLE") onChange();
    } finally {
      setBusy(false);
    }
  }

  const departed = new Date(ride.departureTime) <= new Date();

  // Bekleyen ya da onaylanmış bir isteği varsa onu göster.
  if (myBooking && (myBooking.status === "pending" || myBooking.status === "confirmed")) {
    return (
      <div className="booking-box">
        <div className="booking-box-head">
          <strong>{t("booking.yourRequest")}</strong>
          <BookingStatusTag status={myBooking.status} />
        </div>
        <p className="muted-text">
          {t("booking.seatsCount", { count: myBooking.seats })}
          {myBooking.pickupPoint && ` · 📍 ${myBooking.pickupPoint}`}
        </p>
        {myBooking.status === "pending" && (
          <Countdown until={myBooking.expiresAt} onExpire={onChange} />
        )}
        {myBooking.status === "confirmed" && (
          <p className="field-hint">{t("booking.confirmedHint")}</p>
        )}
        <Link to={`/chats/${myBooking.id}`} className="btn btn--secondary chat-link-btn">
          ✉ {t("chat.messageDriver")}
        </Link>
        <ErrorBox message={error} />
        {!departed && (
          <Button
            variant="outline"
            loading={busy}
            onClick={() =>
              run(() => respondToBooking(myBooking.id, "cancel"), t("booking.cancelledToast"))
            }
          >
            {t("booking.cancel")}
          </Button>
        )}
      </div>
    );
  }

  const previous =
    myBooking && ["rejected", "timeout_cancelled", "ride_cancelled"].includes(myBooking.status)
      ? myBooking.status
      : null;

  if (!canRequest) {
    return previous ? (
      <p className="field-hint field-hint--error">{t(`booking.previous.${previous}`)}</p>
    ) : null;
  }

  // E-postasını doğrulamayan kullanıcı koltuk isteyemez (backend: EMAIL_NOT_VERIFIED).
  if (!user.emailVerified) {
    return (
      <div className="booking-box">
        <p className="field-hint">{t("verify.neededToBook")}</p>
        <Link to="/profile" className="btn btn--secondary">{t("verify.goVerify")}</Link>
      </div>
    );
  }

  const maxSeats = Math.max(1, ride.availableSeats);

  return (
    <div className="booking-box">
      {previous && <p className="field-hint field-hint--error">{t(`booking.previous.${previous}`)}</p>}
      <div className="booking-box-head">
        <label className="field-label" htmlFor="request-seats">{t("booking.seatsToRequest")}</label>
        <SeatStepper id="request-seats" value={seats} min={1} max={maxSeats} onChange={setSeats} />
      </div>

      {showExtras ? (
        <>
          <div className="field">
            <label className="field-label" htmlFor="pickup">{t("booking.pickupPoint")}</label>
            <div className="field-box">
              <input
                id="pickup"
                className="field-input"
                maxLength={MAX_PICKUP_LENGTH}
                placeholder={t("booking.pickupPlaceholder")}
                value={pickupPoint}
                onChange={(e) => setPickupPoint(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label className="field-label" htmlFor="booking-notes">{t("booking.noteToDriver")}</label>
            <textarea
              id="booking-notes"
              className="textarea"
              rows={2}
              maxLength={MAX_BOOKING_NOTES_LENGTH}
              placeholder={t("booking.notePlaceholder")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </>
      ) : (
        <button type="button" className="link-button" onClick={() => setShowExtras(true)}>
          + {t("booking.addDetails")}
        </button>
      )}

      {/* İstekle birlikte sürücü yolcu tercihlerini de görür. */}
      <div className="booking-prefs">
        <span className="field-label">🙋 {t("booking.myPrefs")}</span>
        {user?.preferences?.length > 0 ? (
          <>
            <PreferenceTags preferences={user.preferences} role="passenger" />
            <p className="field-hint">
              {t("booking.myPrefsHint")} <Link to="/profile">{t("booking.editPrefs")}</Link>
            </p>
          </>
        ) : (
          <p className="field-hint">
            {t("booking.noPrefs")} <Link to="/profile">{t("booking.addPrefs")}</Link>
          </p>
        )}
      </div>

      {isPaid && (
        <div className="cost-notice" role="note">
          <p className="cost-notice-title">⛽ {t("cost.passengerNoticeTitle")}</p>
          <p className="cost-notice-text">{t("cost.passengerNotice")}</p>
          <label className="checkbox cost-notice-check">
            <input type="checkbox" checked={costAck} onChange={(e) => setCostAck(e.target.checked)} />
            <span>{t("cost.acknowledge")}</span>
          </label>
        </div>
      )}

      <ErrorBox message={error} />
      <Button
        loading={busy}
        disabled={isPaid && !costAck}
        onClick={() =>
          run(
            () => requestSeat(ride.id, { seats, pickupPoint, notes, costAcknowledged: isPaid && costAck }),
            t("booking.sent")
          )
        }
      >
        {t("detail.requestSeat")}
      </Button>
      <p className="field-hint">{t("booking.holdHint")}</p>
    </div>
  );
}
