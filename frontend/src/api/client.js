import i18n from "../i18n/index.js";

// Tüm backend istekleri bu dosyadaki apiFetch() üzerinden geçer.

const TOKEN_KEY = "isikride_token";

// Oturum her sekmede ayrı tutulur (sessionStorage). localStorage'daki kopya sadece
// yeni açılan sekmenin / tarayıcı yeniden açılınca girişin hatırlanması için.
// Böylece bir sekmede başka hesapla giriş yapmak, açık olan diğer sekmeyi
// sessizce o hesaba çevirmez (ör. sürücü ve yolcu iki sekmede mesajlaşırken).
function readStorage(storage) {
  try {
    return storage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getToken() {
  const own = readStorage(sessionStorage);
  if (own) return own;
  const shared = readStorage(localStorage);
  // Sekme açılırken son girişi devral ve bu sekmeye sabitle.
  if (shared) sessionStorage.setItem(TOKEN_KEY, shared);
  return shared;
}

export function saveToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken() {
  const own = readStorage(sessionStorage);
  sessionStorage.removeItem(TOKEN_KEY);
  // Diğer sekmeler kendi oturumlarında kalır; "hatırlanan" giriş sadece bu sekmenin girişiyse silinir.
  if (!own || readStorage(localStorage) === own) localStorage.removeItem(TOKEN_KEY);
}

// Backend her hatada { error, code } döndürüyor (ör. code: "SEATS_UNAVAILABLE").
// Bu genel kodlarda backend'in kendi (daha ayrıntılı) mesajını gösteririz;
// diğer kodlar seçili dile çevrilir (i18n → errors.codes.*).
const GENERIC_CODES = new Set([
  "VALIDATION_ERROR",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "INTERNAL_ERROR"
]);

// Oturumu hemen kapatan durumlar.
const LOGOUT_CODES = new Set(["SESSION_INVALID", "PASSWORD_CHANGED", "ACCOUNT_SUSPENDED"]);

export function messageFor(code, fallback) {
  if (code && !GENERIC_CODES.has(code)) {
    const key = `errors.codes.${code}`;
    if (i18n.exists(key)) return i18n.t(key);
  }
  return fallback || i18n.t("errors.unexpected");
}

// Hata nesnesine HTTP durumunu ve backend'in hata kodunu ekler.
// Ağ hatasında (sunucu kapalı vb.) status 0 olur.
function createApiError(message, status, code = null, data = null) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  error.data = data; // backend'in ek bilgileri (ör. attemptsLeft)
  return error;
}

// Oturum geçersiz olunca çağrılacak fonksiyon. AuthContext bunu ayarlar.
let onUnauthorized = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// query: { anahtar: değer } → ?anahtar=değer (boş değerler atlanır)
export function toQuery(query = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

export async function apiFetch(path, { method = "GET", body } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw createApiError(i18n.t("errors.network"), 0, "NETWORK");
  }

  // Gövde boş ya da JSON değilse null kalır.
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const code = data?.code ?? null;
    // Token'lı istek 401 aldıysa ya da hesap askıya alındıysa oturumu kapat.
    // (Yanlış şifreyle login de 401 döner ama o zaman token yoktur.)
    if (token && (response.status === 401 || LOGOUT_CODES.has(code))) {
      removeToken();
      if (onUnauthorized) onUnauthorized(code);
    }
    throw createApiError(messageFor(code, data?.error), response.status, code, data);
  }

  return data;
}
