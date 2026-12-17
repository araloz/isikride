import { useTranslation } from "react-i18next";
import { RIDE_OPTION_ICONS } from "../utils/rideOptions.js";

// İlanın seçenekleri rozet olarak. compact: kartlarda sadece simgeler (adı üstüne gelince / ekran okuyucuda).
export default function RideOptionTags({ options, compact = false }) {
  const { t } = useTranslation();
  if (!options || options.length === 0) return null;

  if (compact) {
    return (
      <span className="ride-option-icons" aria-label={options.map((key) => t(`rideOptions.${key}`)).join(", ")}>
        {options.map((key) => (
          <span key={key} title={t(`rideOptions.${key}`)} aria-hidden="true">{RIDE_OPTION_ICONS[key]}</span>
        ))}
      </span>
    );
  }

  return (
    <div className="pref-chips">
      {options.map((key) => (
        <span key={key} className="tag">
          {RIDE_OPTION_ICONS[key]} {t(`rideOptions.${key}`)}
        </span>
      ))}
    </div>
  );
}
