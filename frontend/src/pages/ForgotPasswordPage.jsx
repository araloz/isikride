import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { forgotPassword } from "../api/auth.js";
import AuthHeader from "../components/AuthHeader.jsx";
import EmailInput from "../components/EmailInput.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";

// Şifremi unuttum: e-postaya sıfırlama bağlantısı gönderir (POST /api/auth/forgot-password).
// Bağlantı backend'in kendi şifre sıfırlama sayfasını açar; yeni şifre orada belirlenir.
export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await forgotPassword(email.trim());
      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <AuthHeader subtitle={t("forgot.subtitle")} />

      <main className="card">
        <h2 className="card-title">{t("forgot.title")}</h2>

        {sent ? (
          <div className="info-box" role="status">
            <p>📬 {t("forgot.sent")}</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <p className="field-hint form-hint">{t("forgot.hint")}</p>
            <ErrorBox message={error} />
            <EmailInput value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" loading={submitting} disabled={email.trim() === ""}>
              {t("forgot.submit")}
            </Button>
          </form>
        )}

        <p className="switch-link">
          <Link to="/login">← {t("forgot.backToLogin")}</Link>
        </p>
      </main>
    </div>
  );
}
