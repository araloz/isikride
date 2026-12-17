import { useTranslation } from "react-i18next";
import { COST_ICONS, COST_TYPES } from "../utils/cost.js";

// İlan verirken ücret seçimi: iki büyük seçenek kartı (biri seçilmeden ilan yayınlanmaz).
// value: "free" | "paid" | ""   onChange(yeniDeğer)
export default function CostTypePicker({ value, onChange }) {
  const { t } = useTranslation();
  return (
    <div className="cost-picker" role="radiogroup" aria-label={t("cost.title")}>
      {COST_TYPES.map((type) => (
        <button
          key={type}
          type="button"
          role="radio"
          aria-checked={value === type}
          className={`cost-option ${value === type ? "cost-option--selected" : ""}`}
          onClick={() => onChange(type)}
        >
          <span className="cost-option-icon" aria-hidden="true">{COST_ICONS[type]}</span>
          <span className="cost-option-text">
            <strong>{t(`cost.${type}`)}</strong>
            <span>{t(`cost.${type}Hint`)}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
