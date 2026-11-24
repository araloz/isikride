// Tüm backend istekleri bu dosyadaki apiFetch() üzerinden geçer.

const TOKEN_KEY = "isikride_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY);
}

// Hata nesnesine HTTP durum kodunu ekler; böylece çağıran taraf
// 401 (oturum geçersiz), 404 (bulunamadı) gibi durumları ayırt edebilir.
// Ağ hatasında (sunucu kapalı vb.) status 0 olur.
function createApiError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// 401 gelince oturumu kapatacak fonksiyon. AuthContext bunu ayarlar.
let onUnauthorized = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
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
    throw createApiError("Sunucuya ulaşılamadı. Bağlantını kontrol et.", 0);
  }

  // Gövde boş ya da JSON değilse null kalır.
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    // Token ile yapılan istek 401 aldıysa token geçersizdir: oturumu kapat.
    // (Yanlış şifreyle login de 401 döner ama o zaman token yoktur.)
    if (response.status === 401 && token) {
      removeToken();
      if (onUnauthorized) onUnauthorized();
    }
    throw createApiError(data?.error || "Beklenmeyen bir hata oluştu.", response.status);
  }

  return data;
}
