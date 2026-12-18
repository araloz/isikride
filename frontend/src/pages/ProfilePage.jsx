import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext.jsx";
import { updateMe } from "../api/auth.js";
import { getUser } from "../api/users.js";
import { listMyRides } from "../api/rides.js";
import Button from "../components/Button.jsx";
import BottomNav from "../components/BottomNav.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import LanguageSwitcher from "../components/LanguageSwitcher.jsx";
import PreferencePicker from "../components/PreferencePicker.jsx";
import RolePreferences from "../components/RolePreferences.jsx";
import ReviewList from "../components/ReviewList.jsx";
import TripCard from "../components/TripCard.jsx";
import { showToast } from "../utils/toast.js";
import { formatDate, getInitials } from "../utils/format.js";
import { loadPhoto, savePhoto, resizePhoto } from "../utils/profileExtras.js";
import { isValidPhone, isValidPlate, MAX_BIO_LENGTH } from "../utils/validation.js";

// S10 - Profil ekranı: fotoğraf, hakkımda, yolculuk tercihleri, araç, telefon, istatistikler.
// Bilgiler backend'de (GET/PATCH /api/auth/me); sadece fotoğraf bu tarayıcıda saklanır.
export default function ProfilePage() {
  const { user, logout, setUser } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const fileInput = useRef(null);

  const [photo, setPhoto] = useState(() => loadPhoto(user.id));
  const [draft, setDraft] = useState(null); // düzenleme açıkken formdaki değerler
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [nextRide, setNextRide] = useState(undefined);
  // Herkese açık profil: tamamlanan yolculuk sayıları + son değerlendirmeler
  const [publicInfo, setPublicInfo] = useState(null);

  useEffect(() => {
    listMyRides()
      .then((rides) => {
        const upcoming = rides
          .filter((r) => ["active", "full", "in_progress"].includes(r.status))
          .sort((a, b) => new Date(a.departureTime) - new Date(b.departureTime));
        setNextRide(upcoming[0] || null);
      })
      .catch(() => setNextRide(null));
    getUser(user.id).then(setPublicInfo).catch(() => setPublicInfo(null));
  }, [user.id]);

  async function handlePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const resized = await resizePhoto(file);
      if (!savePhoto(user.id, resized)) {
        showToast(t("profile.saveFailed"), "error");
        return;
      }
      setPhoto(resized);
      showToast(t("profile.photoUpdated"), "success");
    } catch {
      showToast(t("profile.photoInvalid"), "error");
    }
  }

  function removePhoto() {
    savePhoto(user.id, null);
    setPhoto(null);
  }

  function startEdit() {
    setSaveError("");
    setDraft({
      fullName: user.fullName,
      phoneNumber: user.phoneNumber,
      bio: user.bio,
      preferences: [...user.preferences],
      driverPreferences: [...user.driverPreferences],
      carModel: user.carModel,
      carColor: user.carColor,
      carPlate: user.carPlate
    });
  }

  const phoneInvalid = draft && draft.phoneNumber.trim() !== "" && !isValidPhone(draft.phoneNumber);
  const plateInvalid = draft && draft.carPlate.trim() !== "" && !isValidPlate(draft.carPlate);
  const nameEmpty = draft && draft.fullName.trim() === "";

  async function saveEdit(event) {
    event.preventDefault();
    if (phoneInvalid || plateInvalid || nameEmpty) return;
    setSaving(true);
    setSaveError("");
    try {
      const updated = await updateMe(draft);
      setUser(updated);
      setDraft(null);
      showToast(t("profile.saved"), "success");
    } catch (err) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function handleLogout() {
    logout();
    showToast(t("profile.loggedOut"), "info");
    navigate("/welcome", { replace: true });
  }

  const hasRating = user.avgRating !== null && !Number.isNaN(user.avgRating);
  const car = [user.carColor, user.carModel].filter(Boolean).join(" ");

  return (
    <div className="page page--with-nav">
      <header className="profile-header">
        <div className="avatar-wrap">
          {photo ? (
            <img className="avatar avatar--photo" src={photo} alt={user.fullName} />
          ) : (
            <div className="avatar" aria-hidden="true">{getInitials(user.fullName)}</div>
          )}
          <button
            type="button"
            className="avatar-edit"
            onClick={() => fileInput.current?.click()}
            aria-label={t("profile.photoChange")}
            title={t("profile.photoChange")}
          >
            📷
          </button>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={handlePhoto} />
        </div>
        <h1 className="profile-name">{user.fullName}</h1>
        <p className="profile-meta">
          {user.studentNumber || t("register.staff")} · {user.email}
        </p>
        <div>
          {user.emailVerified ? (
            <span className="badge">{t(user.studentNumber ? "profile.verified" : "profile.verifiedStaff")}</span>
          ) : (
            <span className="badge badge--warning">{t("profile.notVerified")}</span>
          )}
          {user.role === "admin" && <span className="badge badge--admin">{t("profile.admin")}</span>}
        </div>
        {photo && (
          <button type="button" className="link-button profile-photo-remove" onClick={removePhoto}>
            {t("profile.photoRemove")}
          </button>
        )}
      </header>

      <main className="card">
        <div className="stats stats--three">
          <div className="stat">
            {hasRating ? (
              <span className="stat-value">
                {user.avgRating.toFixed(1)} <span className="star">★</span>
              </span>
            ) : (
              <span className="stat-value stat-value--empty">{t("profile.noRating")}</span>
            )}
            <span className="stat-label">
              {publicInfo ? t("profile.reviewCount", { count: publicInfo.reviewCount }) : t("profile.rating")}
            </span>
          </div>
          <div className="stat">
            <span className="stat-value">{publicInfo ? publicInfo.ridesAsDriver : "–"}</span>
            <span className="stat-label">{t("profile.ridesAsDriver")}</span>
          </div>
          <div className="stat">
            <span className="stat-value">{publicInfo ? publicInfo.ridesAsPassenger : "–"}</span>
            <span className="stat-label">{t("profile.ridesAsPassenger")}</span>
          </div>
        </div>

        {user.role === "admin" && (
          <Link to="/admin" className="btn btn--secondary admin-link">🛡️ {t("admin.title")}</Link>
        )}

        {draft ? (
          <form className="profile-edit" onSubmit={saveEdit} noValidate>
            <div className="field">
              <label className="field-label" htmlFor="fullName">{t("register.fullName")}</label>
              <div className="field-box">
                <input
                  id="fullName"
                  className="field-input"
                  maxLength={100}
                  value={draft.fullName}
                  onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="phone">{t("profile.phone")}</label>
              <div className="field-box">
                <input
                  id="phone"
                  className="field-input"
                  type="tel"
                  inputMode="tel"
                  placeholder="0532 123 45 67"
                  value={draft.phoneNumber}
                  onChange={(e) => setDraft({ ...draft, phoneNumber: e.target.value })}
                />
              </div>
              <p className={`field-hint ${phoneInvalid ? "field-hint--error" : ""}`}>
                {phoneInvalid ? t("profile.phoneInvalid") : t("profile.phoneHint")}
              </p>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="bio">{t("profile.about")}</label>
              <textarea
                id="bio"
                className="textarea"
                rows={3}
                maxLength={MAX_BIO_LENGTH}
                placeholder={t("profile.aboutPlaceholder")}
                value={draft.bio}
                onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              />
              <p className="field-hint counter">{draft.bio.length} / {MAX_BIO_LENGTH}</p>
            </div>

            <h3 className="profile-subtitle">{t("profile.preferences")}</h3>
            <div className="field">
              <span className="field-label">🙋 {t("profile.prefsAs.passenger")}</span>
              <PreferencePicker
                role="passenger"
                value={draft.preferences}
                onChange={(next) => setDraft({ ...draft, preferences: next })}
              />
            </div>
            <div className="field">
              <span className="field-label">🚗 {t("profile.prefsAs.driver")}</span>
              <PreferencePicker
                role="driver"
                value={draft.driverPreferences}
                onChange={(next) => setDraft({ ...draft, driverPreferences: next })}
              />
              <p className="field-hint">{t("profile.driverPrefsHint")}</p>
            </div>

            <h3 className="profile-subtitle">🚗 {t("profile.car")}</h3>
            <div className="field">
              <label className="field-label" htmlFor="carModel">{t("profile.carModel")}</label>
              <div className="field-box">
                <input
                  id="carModel"
                  className="field-input"
                  placeholder={t("profile.carModelPlaceholder")}
                  maxLength={50}
                  value={draft.carModel}
                  onChange={(e) => setDraft({ ...draft, carModel: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="carColor">{t("profile.carColor")}</label>
              <div className="field-box">
                <input
                  id="carColor"
                  className="field-input"
                  placeholder={t("profile.carColorPlaceholder")}
                  maxLength={30}
                  value={draft.carColor}
                  onChange={(e) => setDraft({ ...draft, carColor: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="carPlate">{t("profile.carPlate")}</label>
              <div className={`field-box profile-plate ${plateInvalid ? "field-box--error" : ""}`}>
                <input
                  id="carPlate"
                  className="field-input"
                  placeholder="34 ABC 123"
                  maxLength={12}
                  value={draft.carPlate}
                  onChange={(e) => setDraft({ ...draft, carPlate: e.target.value })}
                />
              </div>
              <p className={`field-hint ${plateInvalid ? "field-hint--error" : ""}`}>
                {plateInvalid ? t("profile.plateInvalid") : t("profile.plateHint")}
              </p>
            </div>

            <ErrorBox message={saveError} />
            <div className="profile-edit-actions">
              <Button variant="secondary" onClick={() => setDraft(null)}>{t("profile.cancel")}</Button>
              <Button type="submit" loading={saving} disabled={phoneInvalid || plateInvalid || nameEmpty}>
                {t("profile.save")}
              </Button>
            </div>
          </form>
        ) : (
          <>
            <section className="profile-section">
              <div className="profile-section-head">
                <h2 className="profile-section-title">{t("profile.about")}</h2>
                <button type="button" className="link-button" onClick={startEdit}>
                  ✎ {t("profile.edit")}
                </button>
              </div>
              <p className={user.bio ? "profile-bio" : "muted-text"}>
                {user.bio || t("profile.noAbout")}
              </p>
              {user.phoneNumber && <p className="muted-text profile-phone">📞 {user.phoneNumber}</p>}
            </section>

            <section className="profile-section">
              <div className="profile-section-head">
                <h2 className="profile-section-title">{t("profile.preferences")}</h2>
                <button type="button" className="link-button" onClick={startEdit}>
                  ✎ {t("profile.edit")}
                </button>
              </div>
              <RolePreferences
                passenger={user.preferences}
                driver={user.driverPreferences}
                emptyText={t("profile.noPreferences")}
              />
            </section>

            <section className="profile-section">
              <h2 className="profile-section-title">🚗 {t("profile.car")}</h2>
              {car || user.carPlate ? (
                <dl className="profile-car-list">
                  {user.carModel && (
                    <div>
                      <dt>{t("profile.carModel")}</dt>
                      <dd>{user.carModel}</dd>
                    </div>
                  )}
                  {user.carColor && (
                    <div>
                      <dt>{t("profile.carColor")}</dt>
                      <dd>{user.carColor}</dd>
                    </div>
                  )}
                  {user.carPlate && (
                    <div>
                      <dt>{t("profile.carPlate")}</dt>
                      <dd><span className="plate">{user.carPlate}</span></dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="muted-text">{t("profile.noCar")}</p>
              )}
              {user.carPlate && <p className="field-hint">{t("profile.plateVisibility")}</p>}
            </section>

            <section className="profile-section">
              <div className="profile-section-head">
                <h2 className="profile-section-title">{t("profile.nextRide")}</h2>
                <Link to="/my-rides">{t("nav.myRides")} ›</Link>
              </div>
              {nextRide ? (
                <TripCard ride={nextRide} />
              ) : (
                <p className="muted-text">
                  {nextRide === undefined ? t("common.loading") : t("profile.noNextRide")}
                </p>
              )}
            </section>

            {publicInfo && (
              <section className="profile-section">
                <h2 className="profile-section-title">💬 {t("publicProfile.reviews")}</h2>
                <ReviewList reviews={publicInfo.recentReviews} />
              </section>
            )}

            <p className="field-hint profile-local-note">
              {t("profile.memberSince")}: {formatDate(user.createdAt)} · {t("profile.photoLocalNote")}
            </p>
          </>
        )}

        <div className="profile-language">
          <span className="stat-label">{t("common.language")}</span>
          <LanguageSwitcher />
        </div>

        <Button variant="outline" onClick={handleLogout}>
          {t("profile.logout")}
        </Button>
      </main>

      <BottomNav />
    </div>
  );
}
