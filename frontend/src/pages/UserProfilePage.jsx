import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext.jsx";
import { getUser } from "../api/users.js";
import BackButton from "../components/BackButton.jsx";
import BottomNav from "../components/BottomNav.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import LoadingScreen from "../components/LoadingScreen.jsx";
import RolePreferences from "../components/RolePreferences.jsx";
import ReportForm from "../components/ReportForm.jsx";
import ReviewList from "../components/ReviewList.jsx";
import { formatDate, getInitials } from "../utils/format.js";

// Başka bir kullanıcının herkese açık profili (GET /api/users/:id):
// puan, tamamlanan yolculuklar, hakkında, tercihler, araç, son değerlendirmeler.
export default function UserProfilePage() {
  const { id } = useParams();
  const { user: me } = useAuth();
  const { t } = useTranslation();
  const [person, setPerson] = useState(null);
  const [error, setError] = useState("");
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    setPerson(null);
    setError("");
    setNotFound(false);
    getUser(id)
      .then(setPerson)
      .catch((err) => (err.status === 404 ? setNotFound(true) : setError(err.message)));
  }, [id]);

  if (me && id === me.id) return <Navigate to="/profile" replace />;

  if (notFound || error) {
    return (
      <div className="page page--with-nav">
        <div className="center-screen">
          {notFound ? <h1 className="center-screen-title">{t("publicProfile.notFound")}</h1> : <ErrorBox message={error} />}
          <Link to="/">{t("common.backHome")}</Link>
        </div>
        <BottomNav />
      </div>
    );
  }

  if (!person) return <LoadingScreen />;

  const hasRating = person.avgRating !== null && !Number.isNaN(person.avgRating);
  const car = [person.carColor, person.carModel].filter(Boolean).join(" ");

  return (
    <div className="page page--with-nav">
      <header className="profile-header">
        <BackButton className="back-button--floating" />
        <div className="avatar" aria-hidden="true">{getInitials(person.fullName)}</div>
        <h1 className="profile-name">{person.fullName}</h1>
        <p className="profile-meta">{t("publicProfile.memberSince", { date: formatDate(person.createdAt) })}</p>
        {person.emailVerified && (
          <span className="badge">{t(person.isStaff ? "profile.verifiedStaff" : "profile.verified")}</span>
        )}
      </header>

      <main className="card">
        <div className="stats stats--three">
          <div className="stat">
            {hasRating ? (
              <span className="stat-value">
                {person.avgRating.toFixed(1)} <span className="star">★</span>
              </span>
            ) : (
              <span className="stat-value stat-value--empty">{t("profile.noRating")}</span>
            )}
            <span className="stat-label">{t("profile.reviewCount", { count: person.reviewCount })}</span>
          </div>
          <div className="stat">
            <span className="stat-value">{person.ridesAsDriver}</span>
            <span className="stat-label">{t("profile.ridesAsDriver")}</span>
          </div>
          <div className="stat">
            <span className="stat-value">{person.ridesAsPassenger}</span>
            <span className="stat-label">{t("profile.ridesAsPassenger")}</span>
          </div>
        </div>

        <section className="profile-section">
          <h2 className="profile-section-title">{t("profile.about")}</h2>
          <p className={person.bio ? "profile-bio" : "muted-text"}>
            {person.bio || t("publicProfile.noAbout")}
          </p>
        </section>

        {(person.preferences.length > 0 || person.driverPreferences.length > 0) && (
          <section className="profile-section">
            <h2 className="profile-section-title">{t("publicProfile.preferences")}</h2>
            <RolePreferences passenger={person.preferences} driver={person.driverPreferences} />
          </section>
        )}

        {car && (
          <section className="profile-section">
            <h2 className="profile-section-title">🚗 {t("profile.car")}</h2>
            <p className="profile-car">{car}</p>
          </section>
        )}

        <section className="profile-section">
          <h2 className="profile-section-title">💬 {t("publicProfile.reviews")}</h2>
          <ReviewList reviews={person.recentReviews} />
        </section>

        <ReportForm reportedUserId={person.id} />
      </main>

      <BottomNav />
    </div>
  );
}
