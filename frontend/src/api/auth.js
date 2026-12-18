import { apiFetch } from "./client.js";
import { fromApiPreferences, toApiPreferences } from "../utils/preferences.js";

const num = (value) => (value === null || value === undefined ? null : Number(value));

// Backend bazı yerlerde snake_case (full_name), bazı yerlerde camelCase (fullName)
// döndürüyor. Uygulamanın geri kalanı hep bu tek biçimi görür.
export function normalizeUser(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    fullName: raw.full_name ?? raw.fullName ?? "",
    studentNumber: raw.student_id ?? raw.studentNumber ?? "",
    email: raw.email,
    emailVerified: Boolean(raw.email_verified ?? raw.emailVerified),
    role: raw.role,
    avgRating: num(raw.avg_rating ?? raw.avgRating),
    createdAt: raw.created_at ?? raw.createdAt ?? null,
    phoneNumber: raw.phone_number ?? "",
    bio: raw.bio ?? "",
    // Yolcuyken / sürücüyken ayrı tercihler
    preferences: fromApiPreferences(raw.preferences),
    driverPreferences: fromApiPreferences(raw.driver_preferences),
    carModel: raw.car_model ?? "",
    carColor: raw.car_color ?? "",
    carPlate: raw.car_plate ?? ""
  };
}

// Kayıt 1. adım: hesap henüz AÇILMAZ, e-postaya 6 haneli kod gider.
// → { email, expiresInMinutes, resendAfterSeconds }
export async function register({ fullName, studentNumber, email, password }) {
  return apiFetch("/auth/register", {
    method: "POST",
    // Eğitim görevlisinde (@isikun.edu.tr) studentNumber undefined → gönderilmez.
    body: { fullName, studentNumber, email, password }
  });
}

// Kayıt 2. adım: kod doğruysa hesap açılır → { token, user }
export async function verifyRegistration({ email, code }) {
  const data = await apiFetch("/auth/register/verify", {
    method: "POST",
    body: { email, code }
  });
  return { token: data.token, user: normalizeUser(data.user) };
}

// Yeni kod → { expiresInMinutes, resendAfterSeconds }
export async function resendRegistrationCode(email) {
  return apiFetch("/auth/register/resend", { method: "POST", body: { email } });
}

export async function login({ email, password }) {
  const data = await apiFetch("/auth/login", {
    method: "POST",
    body: { email, password }
  });
  return { token: data.token, user: normalizeUser(data.user) };
}

export async function getMe() {
  const data = await apiFetch("/auth/me");
  return normalizeUser(data.user);
}

// Sadece gönderilen alanlar değişir; boş metin → null (alanı temizler).
// changes: { fullName?, phoneNumber?, bio?, preferences?, driverPreferences?, carModel?, carColor?, carPlate? }
export async function updateMe(changes) {
  const body = {};
  for (const [key, value] of Object.entries(changes)) {
    if (key === "preferences" || key === "driverPreferences") body[key] = toApiPreferences(value);
    else if (key === "fullName") body.fullName = value.trim();
    else body[key] = typeof value === "string" && value.trim() === "" ? null : value;
  }
  const data = await apiFetch("/auth/me", { method: "PATCH", body });
  return normalizeUser(data.user);
}

export async function resendVerification() {
  return apiFetch("/auth/resend-verification", { method: "POST" });
}

// Kayıtlı olsun olmasın aynı cevap döner (e-posta tahmin edilemesin diye).
export async function forgotPassword(email) {
  return apiFetch("/auth/forgot-password", { method: "POST", body: { email } });
}
