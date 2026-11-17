import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import GuestRoute from "./components/GuestRoute.jsx";
import LoadingScreen from "./components/LoadingScreen.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";

// "/" adresi: giriş yapılmışsa profile, değilse login sayfasına yönlendir.
function HomeRedirect() {
  const { isLoggedIn, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  return <Navigate to={isLoggedIn ? "/profile" : "/login"} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route
        path="/login"
        element={
          <GuestRoute>
            <LoginPage />
          </GuestRoute>
        }
      />
      <Route
        path="/register"
        element={
          <GuestRoute>
            <RegisterPage />
          </GuestRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      {/* Bilinmeyen her adres ana sayfaya gider */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
