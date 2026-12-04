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
    preferences: fromApiPreferences(raw.preferences),
    carModel: raw.car_model ?? "",
    carColor: raw.car_color ?? "",
    carPlate: raw.car_plate ?? ""
  };
}

// → { user, emailSent }  (kayıt token döndürmez; doğrulama e-postası gider)
export async function register({ fullName, studentNumber, email, password }) {
  const data = await apiFetch("/auth/register", {
    method: "POST",
    body: { fullName, studentNumber, email, password }
  });
  return { user: normalizeUser(data.user), emailSent: data.emailSent !== false };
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
// changes: { fullName?, phoneNumber?, bio?, preferences?, carModel?, carColor?, carPlate? }
export async function updateMe(changes) {
  const body = {};
  for (const [key, value] of Object.entries(changes)) {
    if (key === "preferences") body.preferences = toApiPreferences(value);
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
