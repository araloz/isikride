// Ekranda gösterilen tarih, saat ve isim biçimleri.
// Tüm tarih/saatler Türkiye saatine (Europe/Istanbul) göre gösterilir.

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
  return new Date(value).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TIME_ZONE
  });
}

// "2026-11-25T14:00:00Z" → "17:00"
export function formatTime(value) {
  return new Date(value).toLocaleTimeString("tr-TR", {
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

// Kalkış günü: "Bugün", "Yarın" ya da "25 Kasım"
export function formatDayLabel(value) {
  const date = new Date(value);
  const todayKey = istanbulDayKey(new Date());

  // Bugünün tarihine bir gün ekleyerek yarını bul.
  const [year, month, day] = todayKey.split("-").map(Number);
  const tomorrowKey = istanbulDayKey(new Date(Date.UTC(year, month - 1, day + 1, 12)));

  const key = istanbulDayKey(date);
  if (key === todayKey) return "Bugün";
  if (key === tomorrowKey) return "Yarın";
  return date.toLocaleDateString("tr-TR", {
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

// Mesafe: 850 → "850 m", 3093 → "3,1 km"
export function formatDistance(meters) {
  if (meters === null || meters === undefined || Number.isNaN(meters)) return "-";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} km`;
}

// Geçen süre: 12 → "12 sn önce", 190 → "3 dk önce"
export function formatAgo(value, now = Date.now()) {
  if (!value) return "henüz yok";
  const seconds = Math.max(0, Math.round((now - new Date(value).getTime()) / 1000));
  if (seconds < 5) return "şimdi";
  if (seconds < 60) return `${seconds} sn önce`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} dk önce`;
  return `${Math.floor(seconds / 3600)} sa önce`;
}
