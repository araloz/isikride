import { useTranslation } from "react-i18next";
// Koltuk sayısı için "–  3  +" seçici. min/max dışına çıkılmaz.
export default function SeatStepper({ id, value, min, max, onChange }) {
  const { t } = useTranslation();
  return (
    <div className="stepper" id={id}>
      <button
        type="button"
        className="stepper-button"
        aria-label={t("stepper.decrease")}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        –
      </button>
      <span className="stepper-value" aria-live="polite">{value}</span>
      <button
        type="button"
        className="stepper-button"
        aria-label={t("stepper.increase")}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
