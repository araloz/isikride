// Türkçe karakterlere duyarsız arama: "kadikoy" → "Kadıköy" ile eşleşir.
export function normalizeText(value) {
  return (value || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[–—-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function includesText(haystack, needle) {
  const n = normalizeText(needle);
  if (n === "") return true;
  return normalizeText(haystack).includes(n);
}
