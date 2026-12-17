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
import SearchPage from "./pages/SearchPage.jsx";
import MyRidesPage from "./pages/MyRidesPage.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import UserProfilePage from "./pages/UserProfilePage.jsx";
import AdminPage from "./pages/AdminPage.jsx";
import ChatsPage from "./pages/ChatsPage.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import WelcomePage from "./pages/WelcomePage.jsx";
import OnboardingPreferencesPage from "./pages/OnboardingPreferencesPage.jsx";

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
        path="/welcome"
        element={
          <GuestRoute>
            <WelcomePage />
          </GuestRoute>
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
        path="/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingPreferencesPage />
          </ProtectedRoute>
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
        path="/search"
        element={
          <ProtectedRoute>
            <SearchPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/my-rides"
        element={
          <ProtectedRoute>
            <MyRidesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <GuestRoute>
            <ForgotPasswordPage />
          </GuestRoute>
        }
      />
      <Route
        path="/users/:id"
        element={
          <ProtectedRoute>
            <UserProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute adminOnly>
            <AdminPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/chats"
        element={
          <ProtectedRoute>
            <ChatsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/chats/:bookingId"
        element={
          <ProtectedRoute>
            <ChatPage />
          </ProtectedRoute>
        }
      />
      {/* Bilinmeyen her adres ana sayfaya gider */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
