// Kayıt tamamlanınca bir kerelik "tercihlerini seç" ekranı (/onboarding).
// Bayrak sessionStorage'da: kayıt sayfası giriş yapılır yapılmaz ana sayfaya yönlenmesin diye
// GuestRoute da buna bakar. Ekran kaydedilince ya da atlanınca silinir.
const KEY = "isikride.onboarding";

export function startOnboarding() {
  sessionStorage.setItem(KEY, "1");
}

export function needsOnboarding() {
  return sessionStorage.getItem(KEY) === "1";
}

export function clearOnboarding() {
  sessionStorage.removeItem(KEY);
}
