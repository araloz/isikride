import { useTranslation } from "react-i18next";
import { PREFERENCE_ICONS, preferenceLabel, sortPreferences } from "../utils/preferences.js";

// Tercihleri etiket olarak gösterir. role: "passenger" | "driver" (etiket metni role göre değişebilir)
export default function PreferenceTags({ preferences, role }) {
  const { t } = useTranslation();
  if (!preferences || preferences.length === 0) return null;
  return (
    <div className="pref-chips">
      {sortPreferences(preferences).map((key) => (
        <span key={key} className="tag">
          {PREFERENCE_ICONS[key]} {preferenceLabel(t, key, role)}
        </span>
      ))}
    </div>
  );
}
