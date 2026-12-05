import { createContext, useContext, useEffect, useState } from "react";
import * as authApi from "../api/auth.js";
import {
  getToken,
  saveToken,
  removeToken,
  setUnauthorizedHandler
} from "../api/client.js";
import { disconnectSocket } from "../realtime/socket.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(getToken());
  const [user, setUser] = useState(null);
  // Açılışta token varsa kullanıcı yüklenene kadar true kalır.
  const [loading, setLoading] = useState(Boolean(getToken()));
  // Açılışta sunucuya ulaşılamadıysa true olur (token SİLİNMEZ).
  const [serverUnreachable, setServerUnreachable] = useState(false);
  // Oturum kendiliğinden kapandıysa sebebi (ör. "ACCOUNT_SUSPENDED", "PASSWORD_CHANGED").
  // Giriş ekranında bilgi olarak gösterilir.
  const [logoutReason, setLogoutReason] = useState(null);

  function logout(reason = null) {
    // Çıkış yapan tarayıcıya artık canlı konum / mesaj gelmesin.
    disconnectSocket();
    removeToken();
    setToken(null);
    setUser(null);
    setLogoutReason(typeof reason === "string" ? reason : null);
  }

  // Profil güncellendiğinde / e-posta doğrulandığında kullanıcıyı tazelemek için.
  async function refreshUser() {
    const fresh = await authApi.getMe();
    setUser(fresh);
    return fresh;
  }

  // Token ile kullanıcıyı backend'den getirir.
  // Sadece 401 (token geçersiz) oturumu kapatır. Diğer hatalarda
  // (backend kapalı, ağ yok...) token'ı koruyup "Tekrar dene" ekranı gösteririz.
  function loadUser() {
    setLoading(true);
    setServerUnreachable(false);
    authApi
      .getMe()
      .then(setUser)
      .catch((error) => {
        if (error.status === 401 || error.code === "ACCOUNT_SUSPENDED") {
          logout(error.code);
        } else {
          setServerUnreachable(true);
        }
      })
      .finally(() => setLoading(false));
  }

  // Uygulama açılınca: token varsa kullanıcıyı yükle.
  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (getToken()) loadUser();
  }, []);

  async function login(email, password) {
    const result = await authApi.login({ email, password });
    setLogoutReason(null);
    saveToken(result.token);
    setToken(result.token);
    // Login cevabında öğrenci no ve kayıt tarihi yok; tam bilgiyi /me'den al.
    try {
      setUser(await authApi.getMe());
    } catch (error) {
      logout();
      throw error;
    }
  }

  // Kayıt 1. adım: e-postaya kod gönderir (hesap henüz yok).
  async function register(form) {
    return authApi.register(form);
  }

  // Kayıt 2. adım: kod doğruysa hesap açılır ve oturum başlar.
  async function completeRegistration(email, code) {
    const result = await authApi.verifyRegistration({ email, code });
    setLogoutReason(null);
    saveToken(result.token);
    setToken(result.token);
    try {
      setUser(await authApi.getMe());
    } catch (error) {
      logout();
      throw error;
    }
  }

  const value = {
    user,
    token,
    loading,
    serverUnreachable,
    retry: loadUser,
    isLoggedIn: Boolean(token && user),
    login,
    logout,
    register,
    completeRegistration,
    refreshUser,
    setUser,
    logoutReason
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
