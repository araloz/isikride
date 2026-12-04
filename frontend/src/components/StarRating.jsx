import { useState } from "react";
import { useTranslation } from "react-i18next";

// 1–5 yıldız seçici. readOnly verilirse sadece gösterir.
export default function StarRating({ value, onChange, readOnly = false, size = "md" }) {
  const { t } = useTranslation();
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    <div
      className={`stars stars--${size}`}
      role={readOnly ? "img" : "radiogroup"}
      aria-label={readOnly ? t("rating.starLabel", { count: value }) : t("rating.title")}
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((n) =>
        readOnly ? (
          <span key={n} className={`star-icon ${n <= shown ? "star-icon--on" : ""}`} aria-hidden="true">★</span>
        ) : (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={t("rating.starLabel", { count: n })}
            className={`star-icon ${n <= shown ? "star-icon--on" : ""}`}
            onMouseEnter={() => setHover(n)}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(0)}
            onClick={() => onChange(n)}
          >
            ★
          </button>
        )
      )}
    </div>
  );
}
