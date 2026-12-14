import { useState } from "react";
import { useTranslation } from "react-i18next";
import { createFlag, FLAG_REASONS, MAX_FLAG_DESCRIPTION_LENGTH, PROFILE_FLAG_REASONS } from "../api/flags.js";
import Button from "./Button.jsx";
import ErrorBox from "./ErrorBox.jsx";
import { showToast } from "../utils/toast.js";

// "Sorun bildir": bir yolculuğu ve/veya kişiyi yöneticilere bildirir (POST /api/flags).
// En az biri verilmeli: rideId, reportedUserId
// rideId yoksa (profil sayfası) sadece profille ilgili sebepler gösterilir: sürüşle ilgili
// sorunlar (tehlikeli sürüş, gelmedi...) ancak birlikte yolculuk yapınca, yolculuk sayfasından bildirilir.
export default function ReportForm({ rideId, reportedUserId }) {
  const { t } = useTranslation();
  const profileOnly = !rideId;
  const reasons = profileOnly ? PROFILE_FLAG_REASONS : FLAG_REASONS;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!reason) return;
    setBusy(true);
    setError("");
    try {
      await createFlag({ rideId, reportedUserId, reason, description });
      showToast(t("report.sent"), "success");
      setSent(true);
      setOpen(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p className="field-hint report-sent">✓ {t("report.sentNote")}</p>;

  if (!open) {
    return (
      <button type="button" className="link-button link-button--danger report-link" onClick={() => setOpen(true)}>
        🚩 {t(profileOnly ? "report.openProfile" : "report.open")}
      </button>
    );
  }

  return (
    <form className="report-form" onSubmit={submit}>
      <h2 className="requests-title">🚩 {t(profileOnly ? "report.profileTitle" : "report.title")}</h2>
      <p className="field-hint">{t("report.hint")}</p>
      {profileOnly && <p className="field-hint">{t("report.profileHint")}</p>}
      <div className="pref-chips" role="radiogroup" aria-label={t("report.reason")}>
        {reasons.map((key) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={reason === key}
            aria-pressed={reason === key}
            className="chip-button"
            onClick={() => setReason(key)}
          >
            {t(`report.reasons.${key}`)}
          </button>
        ))}
      </div>
      <textarea
        className="textarea"
        rows={3}
        maxLength={MAX_FLAG_DESCRIPTION_LENGTH}
        placeholder={t("report.descriptionPlaceholder")}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <ErrorBox message={error} />
      <div className="profile-edit-actions">
        <Button variant="secondary" onClick={() => setOpen(false)}>{t("profile.cancel")}</Button>
        <Button type="submit" loading={busy} disabled={!reason}>{t("report.submit")}</Button>
      </div>
    </form>
  );
}
