// Ekranda gösterilen tarih, saat ve isim biçimleri.
// Tüm tarih/saatler Türkiye saatine (Europe/Istanbul) göre, seçili dilde gösterilir.
import i18n, { currentLocale } from "../i18n/index.js";

const TIME_ZONE = "Europe/Istanbul";

// "Fatma Rabia Özden" → "FÖ" (ilk ve son kelimenin baş harfi)
export function getInitials(fullName) {
  const words = (fullName || "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toLocaleUpperCase("tr-TR");
}

// "2026-11-18T..." → "18 Kasım 2026"
export function formatDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString(currentLocale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TIME_ZONE
  });
}

// "2026-11-25T14:00:00Z" → "17:00"
export function formatTime(value) {
  return new Date(value).toLocaleTimeString(currentLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE
  });
}

// Bir tarihin İstanbul'daki gününü "2026-11-25" biçiminde verir.
// (en-CA biçimi tam olarak YYYY-MM-DD üretir; karşılaştırması kolaydır.)
function istanbulDayKey(date) {
  return date.toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
}

// Kalkış günü: "Bugün", "Yarın" ya da "25 Kasım" (İngilizcede "Today", "Tomorrow", "25 November")
export function formatDayLabel(value) {
  const date = new Date(value);
  const todayKey = istanbulDayKey(new Date());

  // Bugünün tarihine bir gün ekleyerek yarını bul.
  const [year, month, day] = todayKey.split("-").map(Number);
  const tomorrowKey = istanbulDayKey(new Date(Date.UTC(year, month - 1, day + 1, 12)));

  const key = istanbulDayKey(date);
  if (key === todayKey) return i18n.t("date.today");
  if (key === tomorrowKey) return i18n.t("date.tomorrow");
  return date.toLocaleDateString(currentLocale(), {
    day: "numeric",
    month: "long",
    timeZone: TIME_ZONE
  });
}

// Puan: 4.8 → "4.8", yoksa null
export function formatRating(rating) {
  if (rating === null || rating === undefined || Number.isNaN(rating)) return null;
  return rating.toFixed(1);
}

// Bitiş zamanına kalan dakika (en az 0). Örn. koltuk isteğinin sürücü yanıt süresi.
export function minutesUntil(value) {
  if (!value) return null;
  return Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / 60000));
}

// 12345 (metre) → "12,3 km" / 800 → "800 m"
export function formatDistance(meters) {
  if (meters === null || meters === undefined || Number.isNaN(meters)) return null;
  if (meters < 1000) return `${Math.round(meters).toLocaleString(currentLocale())} m`;
  return `${(meters / 1000).toLocaleString(currentLocale(), { maximumFractionDigits: 1 })} km`;
}
