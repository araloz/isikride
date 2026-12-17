// İlanın ücret durumu (backend: utils/constants.js → COST_TYPES). Uygulama içinde ödeme YOK.
//   free → ücretsiz
//   paid → ücretli: benzin + otoban/köprü masrafı paylaşılır (elden ödenir)
export const COST_TYPES = ["free", "paid"];

export const COST_ICONS = { free: "🆓", paid: "⛽" };
