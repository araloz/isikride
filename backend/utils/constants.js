// Sürücünün koltuk isteğine yanıt verme süresi.
export const BOOKING_TIMEOUT_MINUTES = 30;
export const BOOKING_TIMEOUT_MS = BOOKING_TIMEOUT_MINUTES * 60 * 1000;

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


// Timeout worker'ın süresi dolmuş istekleri tarama aralığı (15 saniye).
export const TIMEOUT_SWEEP_INTERVAL_MS = 15 * 1000;

// Sürücü yolculuğu kalkıştan en erken bu kadar dakika ÖNCE,
// en geç bu kadar dakika SONRA başlatabilir (± pencere).
export const RIDE_START_WINDOW_MINUTES = 10;


// Değerlendirmede seçilebilecek hızlı etiketler (Mockup S11).
export const REVIEW_TAGS = ["punctual", "safe_driving", "friendly", "clean_car", "good_route", "respectful"];
export const REVIEW_COMMENT_MAX_LENGTH = 300;


// Profilde seçilebilecek yolculuk tercihleri.
export const PREFERENCES = [
  "no_smoking", "iqos_ok", "music", "chatty", "quiet", "pets_ok", "pet_allergy", "luggage",
];
export const BIO_MAX_LENGTH = 300;


// İlanın ücret durumu: ücretsiz ya da ücretli (benzin + otoban/köprü, elden ödenir).
export const COST_TYPES = ["free", "paid"];

// İlan verirken işaretlenebilen yolculuk seçenekleri (gruplar sadece ekranda başlık için).
export const RIDE_OPTIONS = [
  // Eşya (üçünden en fazla biri)
  "no_luggage", "small_bag_only", "large_items",
  // Araç kuralları
  "no_smoking", "pets_ok", "food_ok",
  // Yolculuk ortamı
  "music", "chatty", "quiet",
];
// Her gruptan en fazla BİR seçenek seçilebilir (birbiriyle çelişenler).
export const EXCLUSIVE_RIDE_OPTIONS = [
  ["no_luggage", "small_bag_only", "large_items"],
  ["chatty", "quiet"],
];


// Güvenlik bildirimi sebepleri.
export const FLAG_REASONS = ["unsafe_driving", "no_show", "harassment", "fake_profile", "inappropriate_profile", "other"];
// Yolculuk olmadan, sadece birinin profilinden yapılan şikâyette seçilebilenler:
// sürüşle ilgili sebepler (tehlikeli sürüş, gelmedi...) ancak birlikte yolculuk yapılınca bildirilebilir.
export const PROFILE_FLAG_REASONS = ["inappropriate_profile", "fake_profile"];


// Canlı takip ayarları.
export const LOCATION_MIN_INTERVAL_MS = 5 * 1000;   // iki konum arası en az 5 sn
export const ETA_REFRESH_MS = 30 * 1000;            // OSRM'den varış tahmini en fazla 30 sn'de bir
export const OFF_ROUTE_THRESHOLD_M = 500;           // rotaya 500 m'den uzaksa "rotadan saptı"
export const LONG_STOP_MINUTES = 5;                 // 5 dk boyunca...
export const LONG_STOP_RADIUS_M = 100;              // ...100 m içinde kaldıysa "uzun süre durdu"
export const SIGNAL_LOST_SECONDS = 120;              // 2 dk konum gelmezse "sinyal yok"
export const TRAIL_MAX_POINTS = 500;                // iz için döndürülecek en fazla konum


// E-posta doğrulama.
export const VERIFY_EMAIL_TTL_HOURS = 24;           // doğrulama bağlantısı 24 saat geçerli
export const RESEND_COOLDOWN_SECONDS = 60;          // "tekrar gönder" en fazla dakikada bir

// Şifre sıfırlama.
export const RESET_PASSWORD_TTL_MINUTES = 30;       // sıfırlama bağlantısı 30 dk geçerli
export const MIN_PASSWORD_LENGTH = 8;

// Sohbet.
export const MESSAGE_MAX_LENGTH = 1000;
export const MESSAGE_MIN_INTERVAL_MS = 1000;          // aynı kişi saniyede en fazla 1 mesaj
export const CHAT_OPEN_AFTER_RIDE_HOURS = 24;        // yolculuk bittikten sonra 24 saat daha yazılabilir
export const MESSAGES_PAGE_SIZE = 50;

// ---- Kayıt doğrulama kodu ----
export const SIGNUP_CODE_TTL_MINUTES = 10;          // kod 10 dakika geçerli
export const SIGNUP_CODE_MAX_ATTEMPTS = 5;          // 5 yanlış denemeden sonra yeni kod gerekir
