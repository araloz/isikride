// İlan verirken işaretlenen yolculuk seçenekleri.
// Backend'deki (utils/constants.js → RIDE_OPTIONS, EXCLUSIVE_RIDE_OPTIONS) listelerle AYNI olmalı.
// Çeviriler: rideOptions.<anahtar>, grup başlıkları: rideOptions.groups.<grup>
// single: true → gruptan en fazla bir seçenek (tek seçimli; seçiliye tekrar basınca kalkar).
export const RIDE_OPTION_GROUPS = [
  { key: "luggage", single: true, options: ["no_luggage", "small_bag_only", "large_items"] },
  { key: "rules", options: ["no_smoking", "pets_ok", "food_ok"] },
  { key: "vibe", options: ["music", "chatty", "quiet"] }
];

export const RIDE_OPTIONS = RIDE_OPTION_GROUPS.flatMap((g) => g.options);

export const RIDE_OPTION_ICONS = {
  no_luggage: "🚫",
  small_bag_only: "🎒",
  large_items: "🧳",
  no_smoking: "🚭",
  pets_ok: "🐾",
  food_ok: "🥤",
  music: "🎵",
  chatty: "💬",
  quiet: "🤫"
};

// Birlikte seçilemeyenler: birinden biri seçilince aynı gruptaki diğerleri kendiliğinden kalkar.
const EXCLUSIVE_GROUPS = [
  ["no_luggage", "small_bag_only", "large_items"],
  ["chatty", "quiet"]
];

// Seçeneği aç/kapat; açılınca çelişenleri kaldır. Sonuç her zaman RIDE_OPTIONS sırasında.
export function toggleRideOption(selected, key) {
  if (selected.includes(key)) return selected.filter((k) => k !== key);
  const conflicts = EXCLUSIVE_GROUPS.filter((group) => group.includes(key)).flat();
  const next = selected.filter((k) => !conflicts.includes(k));
  return RIDE_OPTIONS.filter((k) => k === key || next.includes(k));
}

// Profildeki "Yolculuk tercihlerim"den ilan formu için başlangıç seçimi.
// (Profil tercihleri uygulama içinde camelCase tutuluyor: utils/preferences.js)
const FROM_PROFILE = {
  noSmoking: "no_smoking",
  pets: "pets_ok",
  music: "music",
  chatty: "chatty",
  quiet: "quiet",
  luggage: "large_items"
};

export function rideOptionsFromProfile(preferences = []) {
  return RIDE_OPTIONS.filter((key) => preferences.some((p) => FROM_PROFILE[p] === key));
}
