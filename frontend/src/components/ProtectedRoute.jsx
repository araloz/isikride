import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import LoadingScreen from "./LoadingScreen.jsx";
import VerifyEmailBanner from "./VerifyEmailBanner.jsx";

// Sadece giriş yapmış kullanıcılar görebilir; diğerleri /login'e gider.
// adminOnly: sadece role = "admin" (diğerleri ana sayfaya)
export default function ProtectedRoute({ children, adminOnly = false }) {
  const { isLoggedIn, loading, user } = useAuth();

  if (loading) return <LoadingScreen />;
  if (!isLoggedIn) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== "admin") return <Navigate to="/" replace />;
  return (
    <>
      <VerifyEmailBanner />
      {children}
    </>
  );
}
