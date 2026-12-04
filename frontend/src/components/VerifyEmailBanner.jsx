import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext.jsx";
import { resendVerification } from "../api/auth.js";
import { showToast } from "../utils/toast.js";

// E-postası doğrulanmamış kullanıcıya üstte küçük bir uyarı.
// Doğrulama bağlantısı backend'in kendi sayfasında açılır; kullanıcı uygulamaya
// geri döndüğünde (sekme odağı) bilgisini tazeleriz.
export default function VerifyEmailBanner() {
  const { t } = useTranslation();
  const { user, refreshUser } = useAuth();
  const [busy, setBusy] = useState(false);

  const unverified = Boolean(user && !user.emailVerified);

  useEffect(() => {
    if (!unverified) return undefined;
    const onFocus = () => refreshUser().catch(() => {});
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [unverified]);

  if (!unverified) return null;

  async function resend() {
    setBusy(true);
    try {
      await resendVerification();
      showToast(t("verify.resent"), "success");
    } catch (err) {
      if (err.code === "EMAIL_ALREADY_VERIFIED") {
        await refreshUser().catch(() => {});
      } else {
        showToast(err.message, "error");
      }
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    const fresh = await refreshUser().catch(() => null);
    if (fresh?.emailVerified) showToast(t("verify.done"), "success");
    else showToast(t("verify.notYet"), "info");
  }

  return (
    <div className="verify-banner" role="status">
      <span>✉️ {t("verify.banner", { email: user.email })}</span>
      <span className="verify-banner-actions">
        <button type="button" className="link-button" disabled={busy} onClick={resend}>
          {t("verify.resend")}
        </button>
        <button type="button" className="link-button" onClick={check}>
          {t("verify.check")}
        </button>
      </span>
    </div>
  );
}
