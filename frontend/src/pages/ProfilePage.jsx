import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Button from "../components/Button.jsx";
import BottomNav from "../components/BottomNav.jsx";
import { formatDate, getInitials } from "../utils/format.js";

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
    <div className="page page--with-nav">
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

        {user.role === "admin" && (
          <Button onClick={() => navigate("/admin/live")}>Canlı yolculuk takibi (yönetici)</Button>
        )}

        <Button variant="outline" onClick={handleLogout}>
          Çıkış Yap
        </Button>
      </main>

      <BottomNav />
    </div>
  );
}
