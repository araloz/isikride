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
  const { login } = useAuth();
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
      navigate("/profile", { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className="page">
      <AuthHeader subtitle="Işık öğrencilerine özel kampüs araç paylaşımı" />

      <main className="card">
        <h2 className="card-title">Tekrar hoş geldin</h2>

        <form onSubmit={handleSubmit} noValidate>
          <ErrorBox message={error} />

          <EmailInput value={email} onChange={(e) => setEmail(e.target.value)} />

          <Input
            label="Şifre"
            id="password"
            type="password"
            icon="✱"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <Button
            type="submit"
            loading={submitting}
            disabled={email.trim() === "" || password === ""}
          >
            Giriş Yap
          </Button>
        </form>

        <p className="switch-link">
          Hesabın yok mu? <Link to="/register">Kayıt ol</Link>
        </p>
      </main>

      <p className="page-footnote">Sadece @isik.edu.tr ve @isikun.edu.tr hesapları</p>
    </div>
  );
}
