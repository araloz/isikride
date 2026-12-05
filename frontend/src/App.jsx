import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import GuestRoute from "./components/GuestRoute.jsx";
import ServerErrorScreen from "./components/ServerErrorScreen.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import HomePage from "./pages/HomePage.jsx";
import PostRidePage from "./pages/PostRidePage.jsx";
import RideDetailPage from "./pages/RideDetailPage.jsx";
import LiveTripPage from "./pages/LiveTripPage.jsx";
import AdminLivePage from "./pages/AdminLivePage.jsx";

export default function App() {
  const { serverUnreachable, retry } = useAuth();

  // Açılışta backend'e ulaşılamadıysa oturumu kapatmadan bekleme ekranı göster.
  if (serverUnreachable) {
    return <ServerErrorScreen onRetry={retry} />;
  }

  return (
    <Routes>
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <HomePage />
          </ProtectedRoute>
        }
      />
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
      <Route
        path="/rides/new"
        element={
          <ProtectedRoute>
            <PostRidePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/rides/:id"
        element={
          <ProtectedRoute>
            <RideDetailPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/rides/:id/live"
        element={
          <ProtectedRoute>
            <LiveTripPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/live"
        element={
          <ProtectedRoute>
            <AdminLivePage />
          </ProtectedRoute>
        }
      />
      {/* Bilinmeyen her adres ana sayfaya gider */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
