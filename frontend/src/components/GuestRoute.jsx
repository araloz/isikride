import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import LoadingScreen from "./LoadingScreen.jsx";

// Login / Register gibi sayfalar: giriş yapmış kullanıcı /profile'a gider.
export default function GuestRoute({ children }) {
  const { isLoggedIn, loading } = useAuth();

  if (loading) return <LoadingScreen />;
  if (isLoggedIn) return <Navigate to="/profile" replace />;
  return children;
}
