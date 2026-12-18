import { useTranslation } from "react-i18next";
import { showToast } from "../utils/toast.js";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { resendRegistrationCode } from "../api/auth.js";
import AuthHeader from "../components/AuthHeader.jsx";
import EmailInput from "../components/EmailInput.jsx";
import Input from "../components/Input.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import KvkkModal from "../components/KvkkModal.jsx";
import { isStaffEmail, isUniversityEmail, MIN_PASSWORD_LENGTH } from "../utils/validation.js";
import { clearOnboarding, startOnboarding } from "../utils/onboarding.js";

// S02 - Kayıt ekranı
export default function RegisterPage() {
  const { register, completeRegistration } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: "",
    studentNumber: "",
    email: "",
    password: ""
  });
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [kvkkOpen, setKvkkOpen] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // 2. adım: e-postaya gönderilen kod. pendingEmail doluysa kod ekranı gösterilir.
  const [pendingEmail, setPendingEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeMinutes, setCodeMinutes] = useState(10);
  const [resendIn, setResendIn] = useState(0);

  // "Kodu tekrar gönder" geri sayımı
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((sec) => sec - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  // Tek fonksiyonla tüm metin alanlarını güncelle (input'un name'ine göre).
  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  const emailValid = isUniversityEmail(form.email.trim());
  // @isikun.edu.tr → eğitim görevlisi: öğrenci numarası alanı kilitli, gönderilmez.
  const isStaff = isStaffEmail(form.email);
  const passwordShort =
    form.password.length > 0 && form.password.length < MIN_PASSWORD_LENGTH;
  // Backend kuralları (routes/auth.js): tüm alanlar zorunlu, şifre en az 8 karakter.
  const canSubmit =
    form.fullName.trim() !== "" &&
    (isStaff || form.studentNumber.trim() !== "") &&
    emailValid &&
    form.password.length >= MIN_PASSWORD_LENGTH &&
    kvkkAccepted;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setError("");
    setSubmitting(true);
    try {
      const result = await register({
        fullName: form.fullName.trim(),
        studentNumber: isStaff ? undefined : form.studentNumber.trim(),
        email: form.email.trim(),
        password: form.password
      });
      setPendingEmail(result.email || form.email.trim().toLowerCase());
      setCodeMinutes(result.expiresInMinutes || 10);
      setResendIn(result.resendAfterSeconds || 60);
      setCode("");
      showToast(t("register.codeSent"), "success");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify(event) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) return;
    setError("");
    setSubmitting(true);
    try {
      // Hesap açılınca önce yolculuk tercihleri ekranı (yolcuyken / sürücüyken).
      startOnboarding();
      try {
        await completeRegistration(pendingEmail, code);
      } catch (err) {
        clearOnboarding();
        throw err;
      }
      showToast(t("register.success"), "success");
      navigate("/onboarding", { replace: true });
    } catch (err) {
      const left = err.data?.attemptsLeft;
      setError(
        err.code === "CODE_INVALID" && typeof left === "number"
          ? `${err.message} ${t("register.attemptsLeft", { count: left })}`
          : err.message
      );
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setError("");
    try {
      const result = await resendRegistrationCode(pendingEmail);
      setCodeMinutes(result.expiresInMinutes || codeMinutes);
      setResendIn(result.resendAfterSeconds || 60);
      setCode("");
      showToast(t("register.codeResent"), "success");
    } catch (err) {
      setError(err.message);
    }
  }

  function backToForm() {
    setPendingEmail("");
    setCode("");
    setError("");
  }

  if (pendingEmail) {
    return (
      <div className="page">
        <AuthHeader subtitle={t("register.subtitle")} />
        <main className="card">
          <h2 className="card-title">{t("register.codeTitle")}</h2>
          <p className="code-intro">
            {t("register.codeIntro", { email: pendingEmail, minutes: codeMinutes })}
          </p>
          <form onSubmit={handleVerify} noValidate>
            <ErrorBox message={error} />
            <div className="field">
              <label className="field-label" htmlFor="signupCode">{t("register.codeLabel")}</label>
              <div className="field-box">
                <input
                  id="signupCode"
                  className="field-input code-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="••••••"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  autoFocus
                />
              </div>
              <p className="field-hint">{t("register.codeHint")}</p>
            </div>
            <Button type="submit" loading={submitting} disabled={code.length !== 6}>
              {t("register.codeSubmit")}
            </Button>
          </form>
          <div className="code-actions">
            <button type="button" className="link-button" disabled={resendIn > 0} onClick={handleResend}>
              {resendIn > 0 ? t("register.resendIn", { seconds: resendIn }) : t("register.resend")}
            </button>
            <button type="button" className="link-button" onClick={backToForm}>
              {t("register.changeInfo")}
            </button>
          </div>
        </main>
        <p className="page-footnote">{t("auth.footnote")}</p>
      </div>
    );
  }

  return (
    <div className="page">
      <AuthHeader subtitle={t("register.subtitle")} />

      <main className="card">
        <h2 className="card-title">{t("register.title")}</h2>

        <form onSubmit={handleSubmit} noValidate>
          <ErrorBox message={error} />

          {/* Önce e-posta: @isikun.edu.tr ise öğrenci numarası alanı kilitlenir. */}
          <EmailInput
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />

          <Input
            label={t("register.fullName")}
            id="fullName"
            name="fullName"
            icon="☺"
            autoComplete="name"
            placeholder={t("register.fullNamePlaceholder")}
            value={form.fullName}
            onChange={handleChange}
            required
          />

          <Input
            label={t("register.studentNumber")}
            id="studentNumber"
            name="studentNumber"
            icon="#"
            placeholder="22SOFT1005"
            value={isStaff ? t("register.staff") : form.studentNumber}
            onChange={handleChange}
            disabled={isStaff}
            aria-disabled={isStaff || undefined}
            hint={isStaff ? t("register.staffHint") : ""}
            required={!isStaff}
          />

          <Input
            label={t("auth.password")}
            id="password"
            name="password"
            type="password"
            icon="✱"
            autoComplete="new-password"
            placeholder={t("register.passwordPlaceholder", { count: MIN_PASSWORD_LENGTH })}
            value={form.password}
            onChange={handleChange}
            hint={
              passwordShort
                ? t("register.passwordShort", { count: MIN_PASSWORD_LENGTH })
                : t("register.passwordHint", { count: MIN_PASSWORD_LENGTH })
            }
            hintType={passwordShort ? "error" : ""}
            required
          />

          <label className="checkbox">
            <input
              type="checkbox"
              checked={kvkkAccepted}
              onChange={(e) => setKvkkAccepted(e.target.checked)}
            />
            <span>{t("register.kvkk")}</span>
          </label>
          <button type="button" className="link-button kvkk-read" onClick={() => setKvkkOpen(true)}>
            {t("register.kvkkRead")}
          </button>

          <Button type="submit" loading={submitting} disabled={!canSubmit}>
            {t("register.submit")}
          </Button>
        </form>

        <p className="switch-link">
          {t("register.haveAccount")} <Link to="/login">{t("register.login")}</Link>
        </p>
      </main>

      <p className="page-footnote">{t("auth.footnote")}</p>

      {kvkkOpen && (
        <KvkkModal
          onClose={() => setKvkkOpen(false)}
          onAccept={() => {
            setKvkkAccepted(true);
            setKvkkOpen(false);
          }}
        />
      )}
    </div>
  );
}
