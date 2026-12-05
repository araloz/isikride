// Uygulama genelinde kullanılan sabitler. Değer değişirse sadece burayı düzenle.

// Sürücünün koltuk isteklerine yanıt vermesi gereken süre (dakika).
export const BOOKING_TIMEOUT_MINUTES = 30;

// Backend'deki (utils/rideValidation.js) sınırlarla AYNI olmalı.
export const MIN_SEATS = 1;
export const MAX_SEATS = 7;
export const DEFAULT_SEATS = 3;
export const MAX_STOPS = 5;
export const MAX_PLACE_NAME_LENGTH = 100;
export const MAX_NOTES_LENGTH = 500;

// Harita varsayılanı: Şile–İstanbul koridoru.
export const DEFAULT_MAP_CENTER = [41.1, 29.3];
export const DEFAULT_MAP_ZOOM = 10;

// Canlı takip — backend'deki (utils/constants.js) değerlerle AYNI olmalı.
export const LOCATION_SEND_INTERVAL_MS = 5500;   // backend en az 5 sn arayla kabul ediyor
export const SIGNAL_LOST_SECONDS = 120;          // 2 dk konum gelmezse "sinyal yok"
export const LIVE_LIST_REFRESH_MS = 30 * 1000;   // admin listesi yedek yenileme aralığı

// Yolculuk durumlarının ekrandaki adları.
export const RIDE_STATUS_LABELS = {
  active: "Aktif",
  full: "Dolu",
  in_progress: "Yolda",
  done: "Tamamlandı",
  cancelled: "İptal edildi"
};

// Canlı takip uyarılarının ekrandaki adları.
export const ALERT_LABELS = {
  off_route: "Rotadan saptı",
  long_stop: "Uzun süredir duruyor",
  signal_lost: "Sinyal yok"
};
