import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import AuthHeader from "../components/AuthHeader.jsx";
import EmailInput from "../components/EmailInput.jsx";
import Input from "../components/Input.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";

// S01 - Giriş ekranı
export default function LoginPage() {
  const { login, logoutReason } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <AuthHeader subtitle={t("login.subtitle")} />

      <main className="card">
        <h2 className="card-title">{t("login.title")}</h2>

        <form onSubmit={handleSubmit} noValidate>
          {!error && logoutReason && (
            <p className="info-box" role="status">{t(`login.reason.${logoutReason}`, t("login.reason.default"))}</p>
          )}
          <ErrorBox message={error} />

          <EmailInput value={email} onChange={(e) => setEmail(e.target.value)} />

          <Input
            label={t("auth.password")}
            id="password"
            type="password"
            icon="✱"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <p className="forgot-link">
            <Link to="/forgot-password">{t("login.forgot")}</Link>
          </p>

          <Button
            type="submit"
            loading={submitting}
            disabled={email.trim() === "" || password === ""}
          >
            {t("login.submit")}
          </Button>
        </form>

        <p className="switch-link">
          {t("login.noAccount")} <Link to="/register">{t("login.register")}</Link>
        </p>
      </main>

      <p className="page-footnote">{t("auth.footnote")}</p>
    </div>
  );
}
