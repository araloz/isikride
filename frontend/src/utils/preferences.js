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

export function fromApiPreferences(list) {
  return (list || []).map((key) => FROM_API[key]).filter(Boolean);
}

export function toApiPreferences(list) {
  return (list || []).map((key) => API_KEYS[key]).filter(Boolean);
}
