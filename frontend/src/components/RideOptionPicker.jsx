import { useTranslation } from "react-i18next";
import { RIDE_OPTION_GROUPS, RIDE_OPTION_ICONS, toggleRideOption } from "../utils/rideOptions.js";

// Gruplu seçim kutuları (ilan verirken ve aramada filtre olarak).
// selected: ["large_items", ...]  onChange: yeni liste
// Tek seçimli gruplar (eşya) yuvarlak seçim düğmesi gibi görünür; diğerleri onay kutusu gibi.
// exclusive=false: aramada çelişenler de birlikte seçilebilsin diye kısıt uygulanmaz
// (zaten ikisini birden taşıyan ilan olmadığı için sonuç boş çıkar; yine de kafa karıştırmasın diye varsayılan true).
export default function RideOptionPicker({ selected, onChange, exclusive = true }) {
  const { t } = useTranslation();

  function toggle(key) {
    if (exclusive) onChange(toggleRideOption(selected, key));
    else onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  }

  return (
    <div className="ride-option-groups">
      {RIDE_OPTION_GROUPS.map((group) => (
        <div
          key={group.key}
          className={`ride-option-group ${group.single ? "ride-option-group--single" : ""}`}
          role={group.single ? "radiogroup" : "group"}
          aria-label={t(`rideOptions.groups.${group.key}`)}
        >
          <span className="ride-option-group-title">{t(`rideOptions.groups.${group.key}`)}</span>
          <div className="pref-chips">
            {group.options.map((key) => {
              const checked = selected.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  role={group.single ? "radio" : "checkbox"}
                  aria-checked={checked}
                  aria-pressed={checked}
                  className="chip-button ride-option-chip"
                  onClick={() => toggle(key)}
                >
                  <span className="ride-option-check" aria-hidden="true">{checked && !group.single ? "✓" : ""}</span>
                  {RIDE_OPTION_ICONS[key]} {t(`rideOptions.${key}`)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
