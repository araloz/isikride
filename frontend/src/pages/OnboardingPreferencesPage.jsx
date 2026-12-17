import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext.jsx";
import { updateMe } from "../api/auth.js";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import PreferencePicker from "../components/PreferencePicker.jsx";
import { showToast } from "../utils/toast.js";
import { clearOnboarding } from "../utils/onboarding.js";

// Kayıt olur olmaz açılan ekran: yolcuyken ve sürücüyken tercihler ayrı ayrı seçilir.
// Sonradan Profil → Düzenle'den değiştirilebilir; "Şimdilik geç" ile atlanabilir.
export default function OnboardingPreferencesPage() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [passenger, setPassenger] = useState(() => [...user.preferences]);
  const [driver, setDriver] = useState(() => [...user.driverPreferences]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function finish() {
    clearOnboarding();
    navigate("/", { replace: true });
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      setUser(await updateMe({ preferences: passenger, driverPreferences: driver }));
      showToast(t("onboarding.saved"), "success");
      finish();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <main className="form-card onboarding-card">
        <h1 className="onboarding-title">{t("onboarding.title")}</h1>
        <p className="muted-text">{t("onboarding.intro")}</p>

        <section className="onboarding-section">
          <h2 className="profile-subtitle">🙋 {t("profile.prefsAs.passenger")}</h2>
          <p className="field-hint">{t("onboarding.passengerHint")}</p>
          <PreferencePicker value={passenger} onChange={setPassenger} role="passenger" />
        </section>

        <section className="onboarding-section">
          <h2 className="profile-subtitle">🚗 {t("profile.prefsAs.driver")}</h2>
          <p className="field-hint">{t("onboarding.driverHint")}</p>
          <PreferencePicker value={driver} onChange={setDriver} role="driver" />
        </section>

        <ErrorBox message={error} />
        <Button onClick={save} loading={saving}>{t("onboarding.save")}</Button>
        <button type="button" className="link-button onboarding-skip" onClick={finish}>
          {t("onboarding.skip")}
        </button>
        <p className="field-hint">{t("onboarding.later")}</p>
      </main>
    </div>
  );
}
