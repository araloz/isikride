import { MAX_PLACE_NAME_LENGTH } from "./constants.js";

// Ters geocoding: koordinattan okunur bir yer adı üretir (OpenStreetMap Nominatim).
// Nominatim'in kullanım kuralı: saniyede en fazla 1 istek. Bu yüzden sadece
// kullanıcı haritaya tıkladığında çağrılır, asla sürekli değil.

export const FALLBACK_PLACE_NAME = "Seçilen konum";
// Cevap beklenirken ad alanında geçici olarak görünen yazı.
export const LOOKING_UP_PLACE_NAME = "Konum aranıyor...";

// "Atatürk Mahallesi" → "Atatürk Mah." (kısa olsun diye)
function shortenNeighbourhood(name) {
  return name.replace(/\s+Mahallesi$/i, " Mah.");
}

export async function reverseGeocode(lat, lng) {
  const url =
    "https://nominatim.openstreetmap.org/reverse?format=jsonv2" +
    `&lat=${lat}&lon=${lng}&accept-language=tr`;

  try {
    const response = await fetch(url);
    if (!response.ok) return FALLBACK_PLACE_NAME;
    const data = await response.json();
    const address = data.address || {};

    // Mahalle ve ilçe, Nominatim'de farklı alanlarda gelebiliyor.
    const neighbourhood =
      address.suburb || address.neighbourhood || address.quarter || address.village;
    const district =
      address.town || address.city_district || address.county || address.city;

    const parts = [];
    if (neighbourhood) parts.push(shortenNeighbourhood(neighbourhood));
    if (district && district !== neighbourhood) parts.push(district);

    if (parts.length === 0) return FALLBACK_PLACE_NAME;
    return parts.join(", ").slice(0, MAX_PLACE_NAME_LENGTH);
  } catch {
    return FALLBACK_PLACE_NAME;
  }
}

// İleri geocoding: "Pendik" gibi bir metni koordinata çevirir (İstanbul çevresinde arar).
// Sadece kullanıcı "Ara"ya bastığında ve yer, hazır noktalarda bulunamadığında çağrılır.
// Bulunamazsa null döner.
export async function forwardGeocode(text) {
  const url =
    "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=tr" +
    "&viewbox=28.4,41.6,29.95,40.75&bounded=1&accept-language=tr" +
    `&q=${encodeURIComponent(text)}`;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const [first] = await response.json();
    if (!first) return null;
    return { lat: Number(first.lat), lng: Number(first.lon) };
  } catch {
    return null;
  }
}
