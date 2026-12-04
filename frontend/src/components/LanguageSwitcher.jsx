import { useTranslation } from "react-i18next";
import { LANGUAGES } from "../i18n/index.js";

// Dil seçici: her dil kendi adıyla listelenir. Seçim tarayıcıda saklanır.
// variant: "light" (beyaz zemin) ya da "dark" (lacivert başlık üstü)
export default function LanguageSwitcher({ variant = "light" }) {
  const { i18n, t } = useTranslation();

  return (
    <label className={`lang-select lang-select--${variant}`}>
      <span className="lang-select-icon" aria-hidden="true">🌐</span>
      <span className="visually-hidden">{t("common.language")}</span>
      <select value={i18n.language} onChange={(e) => i18n.changeLanguage(e.target.value)}>
        {LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code} lang={lang.code}>
            {lang.name}
          </option>
        ))}
      </select>
    </label>
  );
}
