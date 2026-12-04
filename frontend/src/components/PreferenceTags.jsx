import { useTranslation } from "react-i18next";
import { PREFERENCE_ICONS } from "../utils/preferences.js";

export default function PreferenceTags({ preferences }) {
  const { t } = useTranslation();
  if (!preferences || preferences.length === 0) return null;
  return (
    <div className="pref-chips">
      {preferences.map((key) => (
        <span key={key} className="tag">
          {PREFERENCE_ICONS[key]} {t(`profile.prefs.${key}`)}
        </span>
      ))}
    </div>
  );
}
