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

  function logout() {
    disconnectSocket();
    removeToken();
    setToken(null);
    setUser(null);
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
        if (error.status === 401) {
          logout();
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

  async function register(form) {
    await authApi.register(form);
    // Kayıt token döndürmüyor; aynı bilgilerle hemen giriş yap.
    await login(form.email, form.password);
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
    register
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
