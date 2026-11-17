import { createContext, useContext, useEffect, useState } from "react";
import * as authApi from "../api/auth.js";
import {
  getToken,
  saveToken,
  removeToken,
  setUnauthorizedHandler
} from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(getToken());
  const [user, setUser] = useState(null);
  // Açılışta token varsa kullanıcı yüklenene kadar true kalır.
  const [loading, setLoading] = useState(Boolean(getToken()));

  function logout() {
    removeToken();
    setToken(null);
    setUser(null);
  }

  // Uygulama açılınca: token varsa kullanıcıyı backend'den getir.
  useEffect(() => {
    setUnauthorizedHandler(logout);

    if (!getToken()) return;
    authApi
      .getMe()
      .then(setUser)
      .catch(logout)
      .finally(() => setLoading(false));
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
