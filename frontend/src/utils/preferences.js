// Yolculuk tercihleri. Backend (utils/constants.js → PREFERENCES) snake_case
// anahtarlar kullanıyor; uygulama içinde ve çevirilerde camelCase kullanıyoruz.
const API_KEYS = {
  noSmoking: "no_smoking",
  iqosOk: "iqos_ok",
  music: "music",
  chatty: "chatty",
  quiet: "quiet",
  pets: "pets_ok",
  petAllergy: "pet_allergy",
  luggage: "luggage"
};
const FROM_API = Object.fromEntries(Object.entries(API_KEYS).map(([k, v]) => [v, k]));

export const PREFERENCE_KEYS = Object.keys(API_KEYS);

export const PREFERENCE_ICONS = {
  noSmoking: "🚭",
  iqosOk: "💨",
  music: "🎵",
  chatty: "💬",
  quiet: "🤫",
  pets: "🐾",
  petAllergy: "🤧",
  luggage: "🧳"
};

// Backend: "Sohbet severim" ve "Sessiz yolculuk" aynı anda seçilemez.
export const EXCLUSIVE_PREFERENCES = { chatty: "quiet", quiet: "chatty" };

// Bir tercihi aç/kapat; "Sohbet severim" seçilince "Sessiz yolculuk" kalkar (ve tersi).
export function togglePreference(list, key) {
  const has = list.includes(key);
  let next = has ? list.filter((k) => k !== key) : [...list, key];
  if (!has && EXCLUSIVE_PREFERENCES[key]) next = next.filter((k) => k !== EXCLUSIVE_PREFERENCES[key]);
  return next;
}

// Bazı tercihler yolcu için farklı okunur ("Bagaj yeri var" → "Yanımda bagaj olur").
// role: "passenger" | "driver". Yolcuya özel çeviri yoksa ortak çeviri kullanılır.
export function preferenceLabel(t, key, role) {
  const common = t(`profile.prefs.${key}`);
  return role === "passenger" ? t(`profile.prefsPassenger.${key}`, { defaultValue: common }) : common;
}

// Sabit sıralama (seçim sırası değil): ekranda hep aynı düzende görünsün.
export function sortPreferences(list) {
  return PREFERENCE_KEYS.filter((key) => (list || []).includes(key));
}

export function fromApiPreferences(list) {
  return (list || []).map((key) => FROM_API[key]).filter(Boolean);
}

export function toApiPreferences(list) {
  return (list || []).map((key) => API_KEYS[key]).filter(Boolean);
}
