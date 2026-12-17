import { useTranslation } from "react-i18next";
import {
  PREFERENCE_ICONS,
  PREFERENCE_KEYS,
  preferenceLabel,
  togglePreference
} from "../utils/preferences.js";

// Tercih seçici (aç/kapat çipleri). role: "passenger" | "driver"
// value: seçili anahtarlar, onChange(yeniListe)
export default function PreferencePicker({ value, onChange, role }) {
  const { t } = useTranslation();
  return (
    <div className="pref-chips" role="group">
      {PREFERENCE_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          className="chip-button"
          aria-pressed={value.includes(key)}
          onClick={() => onChange(togglePreference(value, key))}
        >
          {PREFERENCE_ICONS[key]} {preferenceLabel(t, key, role)}
        </button>
      ))}
    </div>
  );
}
