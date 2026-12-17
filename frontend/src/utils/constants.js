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

// Yolculuk, kalkıştan en erken bu kadar dakika önce, en geç bu kadar dakika sonra başlatılabilir
// (± pencere; backend: RIDE_START_WINDOW_MINUTES).
export const RIDE_START_WINDOW_MINUTES = 10;

export const MAX_REVIEW_COMMENT_LENGTH = 300;
