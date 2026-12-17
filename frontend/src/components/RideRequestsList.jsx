import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { respondToBooking } from "../api/bookings.js";
import BookingStatusTag from "./BookingStatusTag.jsx";
import Countdown from "./Countdown.jsx";
import PreferenceTags from "./PreferenceTags.jsx";
import ErrorBox from "./ErrorBox.jsx";
import { showToast } from "../utils/toast.js";
import { formatRating, getInitials } from "../utils/format.js";

// Yolcunun adı/fotoğrafı profiline gider (id yoksa düz metin kalır).
// hidden: aynı profile giden ikinci bağlantı (fotoğraf) ekran okuyucuda tekrar okunmasın.
function PassengerLink({ id, className, hidden = false, children }) {
  if (!id) return children;
  return (
    <Link to={`/users/${id}`} className={className} aria-hidden={hidden || undefined} tabIndex={hidden ? -1 : undefined}>
      {children}
    </Link>
  );
}

// Sürücü tarafı: bu ilana gelen koltuk istekleri. Bekleyenler Onayla / Reddet ile yanıtlanır.
// (Koltuklar istek anında ayrıldığı için onaylarken ayrıca yer kontrolü gerekmez.)
export default function RideRequestsList({ bookings, canRespond = true, onChange }) {
  const { t } = useTranslation();
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  async function answer(booking, action) {
    setBusyId(booking.id);
    setError("");
    try {
      await respondToBooking(booking.id, action);
      showToast(t(action === "approve" ? "booking.acceptedToast" : "booking.rejectedToast"), "success");
      onChange();
    } catch (err) {
      setError(err.message);
      if (err.code === "BOOKING_EXPIRED" || err.code === "BOOKING_NOT_PENDING") onChange();
    } finally {
      setBusyId(null);
    }
  }

  // Yolcunun kendi iptal ettiği istekleri listede göstermeye gerek yok.
  const visible = bookings.filter((b) => b.status !== "cancelled_by_user");
  const confirmedSeats = visible
    .filter((b) => b.status === "confirmed")
    .reduce((sum, b) => sum + b.seats, 0);

  return (
    <section className="requests">
      <h2 className="requests-title">
        {t("booking.requestsTitle")}
        <span className="sheet-count"> · {visible.length}</span>
      </h2>
      {confirmedSeats > 0 && (
        <p className="muted-text">{t("booking.confirmedSeats", { count: confirmedSeats })}</p>
      )}
      <ErrorBox message={error} />

      {visible.length === 0 && <p className="muted-text">{t("booking.noRequests")}</p>}

      <ul className="request-list">
        {visible.map((booking) => {
          const rating = formatRating(booking.passengerRating);
          return (
            <li key={booking.id} className="request-item">
              <PassengerLink id={booking.passengerId} className="request-avatar-link" hidden>
                <span className="avatar avatar--small" aria-hidden="true">
                  {getInitials(booking.passengerName)}
                </span>
              </PassengerLink>
              <div className="request-info">
                <p className="request-name">
                  <PassengerLink id={booking.passengerId} className="request-name-link">
                    {booking.passengerName}
                  </PassengerLink>
                  {rating && (
                    <span className="trip-card-rating">
                      {" "}<span className="star">★</span> {rating}
                    </span>
                  )}
                </p>
                <p className="muted-text">
                  {t("booking.seatsCount", { count: booking.seats })}
                  {booking.pickupPoint && ` · 📍 ${booking.pickupPoint}`}
                </p>
                {booking.notes && <p className="request-note">“{booking.notes}”</p>}
                {booking.passengerPreferences.length > 0 && (
                  <div className="request-prefs">
                    <PreferenceTags preferences={booking.passengerPreferences} role="passenger" />
                  </div>
                )}
                {["pending", "confirmed"].includes(booking.status) && (
                  <Link to={`/chats/${booking.id}`} className="chat-link">✉ {t("chat.message")}</Link>
                )}
                {booking.status === "pending" && (
                  <Countdown until={booking.expiresAt} labelKey="booking.answerWithin" onExpire={onChange} />
                )}
              </div>
              {booking.status === "pending" && canRespond ? (
                <div className="request-actions">
                  <button
                    type="button"
                    className="chip-button chip-button--success"
                    disabled={busyId === booking.id}
                    onClick={() => answer(booking, "approve")}
                  >
                    {t("booking.accept")}
                  </button>
                  <button
                    type="button"
                    className="chip-button chip-button--danger"
                    disabled={busyId === booking.id}
                    onClick={() => answer(booking, "reject")}
                  >
                    {t("booking.reject")}
                  </button>
                </div>
              ) : (
                <BookingStatusTag status={booking.status} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
