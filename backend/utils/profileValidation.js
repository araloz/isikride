import { BIO_MAX_LENGTH, PREFERENCES } from "./constants.js";

// "34 abc 123" / "34ABC123" → "34 ABC 123". Geçersizse null.
// Türk plakası: il kodu (01–81) + 1–3 harf + 2–4 rakam.
export function normalizePlate(value) {
  const compact = value.toUpperCase().replace(/\s+/g, "");
  const match = compact.match(/^(0[1-9]|[1-7]\d|8[01])([A-Z]{1,3})(\d{2,4})$/);
  if (!match) return null;
  return `${match[1]} ${match[2]} ${match[3]}`;
}

// "0532 123 45 67" / "+90 532 1234567" / "5321234567" → "+905321234567". Geçersizse null.
export function normalizePhone(value) {
  const digits = value.replace(/\D/g, "");
  const match = digits.match(/^(?:90|0)?(5\d{9})$/);
  if (!match) return null;
  return `+90${match[1]}`;
}

// Gövdede gelen alanlardan hangi sütunun neye güncelleneceğini hesaplar.
// Sadece GÖNDERİLEN alanlar değişir; bir alanı silmek için null gönderilir.
// Dönüş: { error } ya da { updates: { sütun_adı: değer } }
export function buildProfileUpdates(body) {
  const updates = {};

  if (body.fullName !== undefined) {
    if (typeof body.fullName !== "string" || body.fullName.trim() === "" || body.fullName.length > 100) {
      return { error: "Ad soyad boş olamaz (en fazla 100 karakter)." };
    }
    updates.full_name = body.fullName.trim();
  }

  if (body.phoneNumber !== undefined) {
    if (body.phoneNumber === null || body.phoneNumber === "") {
      updates.phone_number = null;
    } else {
      const phone = typeof body.phoneNumber === "string" ? normalizePhone(body.phoneNumber) : null;
      if (!phone) return { error: "Telefon numarası geçersiz (ör. 0532 123 45 67)." };
      updates.phone_number = phone;
    }
  }

  if (body.bio !== undefined) {
    if (body.bio !== null && (typeof body.bio !== "string" || body.bio.length > BIO_MAX_LENGTH)) {
      return { error: `Tanıtım en fazla ${BIO_MAX_LENGTH} karakter olabilir.` };
    }
    updates.bio = body.bio?.trim() || null;
  }

  // preferences: yolcuyken, driverPreferences: sürücüyken (aynı seçenek listesi, ayrı seçimler)
  for (const [field, column] of [["preferences", "preferences"], ["driverPreferences", "driver_preferences"]]) {
    if (body[field] === undefined) continue;
    const prefs = body[field];
    if (!Array.isArray(prefs) || prefs.some((p) => !PREFERENCES.includes(p))) {
      return { error: `Geçerli tercihler: ${PREFERENCES.join(", ")}` };
    }
    if (prefs.includes("chatty") && prefs.includes("quiet")) {
      return { error: "\"Sohbet severim\" ve \"Sessiz yolculuk\" aynı anda seçilemez." };
    }
    updates[column] = [...new Set(prefs)];
  }

  if (body.carModel !== undefined) {
    if (body.carModel !== null && (typeof body.carModel !== "string" || body.carModel.length > 50)) {
      return { error: "Araç modeli en fazla 50 karakter olabilir." };
    }
    updates.car_model = body.carModel?.trim() || null;
  }

  if (body.carColor !== undefined) {
    if (body.carColor !== null && (typeof body.carColor !== "string" || body.carColor.length > 30)) {
      return { error: "Araç rengi en fazla 30 karakter olabilir." };
    }
    updates.car_color = body.carColor?.trim() || null;
  }

  if (body.carPlate !== undefined) {
    if (body.carPlate === null || body.carPlate === "") {
      updates.car_plate = null;
    } else {
      const plate = typeof body.carPlate === "string" ? normalizePlate(body.carPlate) : null;
      if (!plate) return { error: "Plaka geçersiz (ör. 34 ABC 123)." };
      updates.car_plate = plate;
    }
  }

  if (Object.keys(updates).length === 0) {
    return { error: "Güncellenecek bir alan gönderilmedi." };
  }

  return { updates };
}