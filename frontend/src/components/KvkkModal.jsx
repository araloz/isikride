import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

// KVKK aydınlatma metni. Kayıt ekranındaki "Metni oku" ile açılır.
// "Okudum, kabul ediyorum" butonu onaylamayı da işaretler.
export default function KvkkModal({ onClose, onAccept }) {
  const { t } = useTranslation();
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const paragraphs = t("kvkk.body").split("\n\n");

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kvkk-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="kvkk-title" className="modal-title">{t("kvkk.title")}</h2>
          <button
            ref={closeRef}
            type="button"
            className="modal-close"
            aria-label={t("kvkk.close")}
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <div className="modal-body">
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            {t("kvkk.close")}
          </button>
          <button type="button" className="btn btn--primary" onClick={onAccept}>
            {t("kvkk.accept")}
          </button>
        </div>
      </div>
    </div>
  );
}
