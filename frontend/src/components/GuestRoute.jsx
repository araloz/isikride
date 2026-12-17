import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import LoadingScreen from "./LoadingScreen.jsx";
import { needsOnboarding } from "../utils/onboarding.js";

// Login / Register gibi sayfalar: giriş yapmış kullanıcı ana sayfaya (/) gider.
// Kaydı yeni tamamlayan ise önce tercih seçme ekranına (/onboarding).
export default function GuestRoute({ children }) {
  const { isLoggedIn, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (isLoggedIn) return <Navigate to={needsOnboarding() ? "/onboarding" : "/"} replace />;
  return children;
}
