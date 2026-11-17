import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import AuthHeader from "../components/AuthHeader.jsx";
import EmailInput from "../components/EmailInput.jsx";
import Input from "../components/Input.jsx";
import Button from "../components/Button.jsx";
import ErrorBox from "../components/ErrorBox.jsx";
import { isUniversityEmail, MIN_PASSWORD_LENGTH } from "../utils/validation.js";

// S02 - Kayıt ekranı
export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: "",
    studentNumber: "",
    email: "",
    password: ""
  });
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Tek fonksiyonla tüm metin alanlarını güncelle (input'un name'ine göre).
  function handleChange(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  const emailValid = isUniversityEmail(form.email.trim());
  const passwordShort =
    form.password.length > 0 && form.password.length < MIN_PASSWORD_LENGTH;
  const canSubmit = emailValid && kvkkAccepted;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setError("");
    setSubmitting(true);
    try {
      await register({
        fullName: form.fullName.trim(),
        studentNumber: form.studentNumber.trim(),
        email: form.email.trim(),
        password: form.password
      });
      navigate("/profile", { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <AuthHeader subtitle="Tek hesap – istediğin zaman sürücü ya da yolcu ol." />

      <main className="card">
        <h2 className="card-title">Hesap oluştur</h2>

        <form onSubmit={handleSubmit} noValidate>
          <ErrorBox message={error} />

          <Input
            label="Ad soyad"
            id="fullName"
            name="fullName"
            icon="☺"
            autoComplete="name"
            placeholder="Ad Soyad"
            value={form.fullName}
            onChange={handleChange}
            required
          />

          <Input
            label="Öğrenci numarası"
            id="studentNumber"
            name="studentNumber"
            icon="#"
            placeholder="22SOFT1005"
            value={form.studentNumber}
            onChange={handleChange}
            required
          />

          <EmailInput
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />

          <Input
            label="Şifre"
            id="password"
            name="password"
            type="password"
            icon="✱"
            autoComplete="new-password"
            placeholder="En az 8 karakter"
            value={form.password}
            onChange={handleChange}
            hint={
              passwordShort
                ? `⚠ Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`
                : `En az ${MIN_PASSWORD_LENGTH} karakter.`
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
            <span>KVKK aydınlatma metnini okudum ve kabul ediyorum</span>
          </label>

          <Button type="submit" loading={submitting} disabled={!canSubmit}>
            Kayıt Ol
          </Button>
        </form>

        <p className="switch-link">
          Zaten hesabın var mı? <Link to="/login">Giriş yap</Link>
        </p>
      </main>

      <p className="page-footnote">Sadece @isik.edu.tr ve @isikun.edu.tr hesapları</p>
    </div>
  );
}
