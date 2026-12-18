// Backend'deki (backend/utils) regex ile AYNI olmalı.
const UNIVERSITY_EMAIL_REGEX =
  /^[a-z0-9._%+-]+@(isik\.edu\.tr|isikun\.edu\.tr)$/i;

export function isUniversityEmail(email) {
  return UNIVERSITY_EMAIL_REGEX.test(email);
}

// @isikun.edu.tr → eğitim görevlisi: öğrenci numarası yok (backend: utils/validation.js isStaffEmail).
export function isStaffEmail(email) {
  return /@isikun\.edu\.tr$/i.test(email.trim());
}

export const MIN_PASSWORD_LENGTH = 8;

// Profil alanları — backend: utils/profileValidation.js ile AYNI kurallar.
export const MAX_BIO_LENGTH = 300;

// Türk plakası: il kodu (01–81) + 1–3 harf + 2–4 rakam. "34 abc 123" de kabul.
export function isValidPlate(value) {
  const compact = value.toLocaleUpperCase("en-US").replace(/\s+/g, "");
  return /^(0[1-9]|[1-7]\d|8[01])([A-Z]{1,3})(\d{2,4})$/.test(compact);
}

// Cep telefonu: "0532 123 45 67", "+90 532 1234567", "5321234567"
export function isValidPhone(value) {
  const digits = value.replace(/\D/g, "");
  return /^(?:90|0)?(5\d{9})$/.test(digits);
}
