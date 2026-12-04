import { useTranslation } from "react-i18next";

// Backend'deki bookings.status değerleri (routes/bookings.js)
const TONES = {
  pending: "",
  confirmed: "success",
  rejected: "error",
  timeout_cancelled: "muted",
  cancelled_by_user: "muted",
  ride_cancelled: "error"
};

// Koltuk isteğinin durumu: Onay bekliyor / Onaylandı / Reddedildi / Süresi doldu / ...
export default function BookingStatusTag({ status }) {
  const { t } = useTranslation();
  const tone = TONES[status] ?? "";
  return (
    <span className={`tag ${tone ? `tag--${tone}` : ""}`}>{t(`booking.status.${status}`)}</span>
  );
}
