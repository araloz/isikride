import { useState } from "react";
import { useTranslation } from "react-i18next";

// Etiketli metin kutusu. "hint" altta küçük bir mesaj gösterir;
// hintType "success" (yeşil), "error" (kırmızı) ya da boş (gri) olabilir.
// type="password" ise sağda göz butonu çıkar: yazılan şifre gösterilip gizlenebilir.
export default function Input({ label, id, icon, hint, hintType, type, ...inputProps }) {
  const { t } = useTranslation();
  const [reveal, setReveal] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword && reveal ? "text" : type;

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div
        className={`field-box ${hintType ? `field-box--${hintType}` : ""} ${
          inputProps.disabled ? "field-box--disabled" : ""
        }`}
      >
        {icon && <span className="field-icon" aria-hidden="true">{icon}</span>}
        <input id={id} className="field-input" type={inputType} {...inputProps} />
        {isPassword && (
          <button
            type="button"
            className="reveal-button"
            aria-label={reveal ? t("auth.hidePassword") : t("auth.showPassword")}
            aria-pressed={reveal}
            onClick={() => setReveal((v) => !v)}
          >
            {reveal ? t("auth.hidePassword") : t("auth.showPassword")}
          </button>
        )}
      </div>
      {hint && <p className={`field-hint ${hintType ? `field-hint--${hintType}` : ""}`}>{hint}</p>}
    </div>
  );
}
