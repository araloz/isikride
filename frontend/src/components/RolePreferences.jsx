import { useTranslation } from "react-i18next";
import PreferenceTags from "./PreferenceTags.jsx";

// Profilde iki ayrı tercih listesi: yolcuyken ve sürücüyken.
// Boş olan grup gösterilmez; ikisi de boşsa emptyText (verilmişse) görünür.
export default function RolePreferences({ passenger, driver, emptyText }) {
  const { t } = useTranslation();
  const groups = [
    ["passenger", "🙋", passenger],
    ["driver", "🚗", driver]
  ].filter(([, , list]) => list && list.length > 0);

  if (groups.length === 0) {
    return emptyText ? <p className="muted-text">{emptyText}</p> : null;
  }
  return (
    <div className="role-prefs">
      {groups.map(([role, icon, list]) => (
        <div key={role} className="role-prefs-group">
          <span className="role-prefs-title">{icon} {t(`profile.prefsAs.${role}`)}</span>
          <PreferenceTags preferences={list} role={role} />
        </div>
      ))}
    </div>
  );
}
