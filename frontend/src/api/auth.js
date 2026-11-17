import { apiFetch } from "./client.js";

// Backend bazı yerlerde snake_case (full_name), bazı yerlerde camelCase (fullName)
// döndürüyor. Uygulamanın geri kalanı hep bu tek biçimi görür.
export function normalizeUser(raw) {
  if (!raw) return null;
  const rating = raw.avg_rating ?? raw.avgRating ?? null;
  return {
    id: raw.id,
    fullName: raw.full_name ?? raw.fullName ?? "",
    studentNumber: raw.student_id ?? raw.studentNumber ?? "",
    email: raw.email,
    role: raw.role,
    avgRating: rating === null ? null : Number(rating),
    createdAt: raw.created_at ?? raw.createdAt ?? null
  };
}

export async function register({ fullName, studentNumber, email, password }) {
  const data = await apiFetch("/auth/register", {
    method: "POST",
    body: { fullName, studentNumber, email, password }
  });
  return normalizeUser(data.user);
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
