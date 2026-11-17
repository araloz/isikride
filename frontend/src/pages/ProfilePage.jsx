import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Button from "../components/Button.jsx";

// "Fatma Rabia Özden" → "FÖ" (ilk ve son kelimenin baş harfi)
function getInitials(fullName) {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toLocaleUpperCase("tr-TR");
}

// "2026-11-18T..." → "18 Kasım 2026"
function formatDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

// S10 - Profil ekranı
export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  const hasRating = user.avgRating !== null && !Number.isNaN(user.avgRating);

  return (
    <div className="page">
      <header className="profile-header">
        <div className="avatar" aria-hidden="true">{getInitials(user.fullName)}</div>
        <h1 className="profile-name">{user.fullName}</h1>
        <p className="profile-meta">
          {user.studentNumber} · {user.email}
        </p>
        <span className="badge">✓ Doğrulanmış öğrenci</span>
      </header>

      <main className="card">
        <div className="stats">
          <div className="stat">
            {hasRating ? (
              <span className="stat-value">
                {user.avgRating.toFixed(1)} <span className="star">★</span>
              </span>
            ) : (
              <span className="stat-value stat-value--empty">Henüz puan yok</span>
            )}
            <span className="stat-label">Puan</span>
          </div>
          <div className="stat">
            <span className="stat-value stat-value--small">{formatDate(user.createdAt)}</span>
            <span className="stat-label">Üyelik tarihi</span>
          </div>
        </div>

        <Button variant="outline" onClick={handleLogout}>
          Çıkış Yap
        </Button>
      </main>
    </div>
  );
}
