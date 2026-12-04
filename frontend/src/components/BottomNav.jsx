import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";

// Giriş yapılmış ekranların altındaki sabit menü.
const TABS = [
  { key: "home", icon: "⌂", to: "/" },
  { key: "search", icon: "⚲", to: "/search" },
  { key: "post", icon: "+", to: "/rides/new" },
  { key: "myRides", icon: "☰", to: "/my-rides" },
  { key: "profile", icon: "☺", to: "/profile" }
];

export default function BottomNav() {
  const { t } = useTranslation();

  return (
    <nav className="bottom-nav" aria-label={t("nav.menu")}>
      {TABS.map((tab) => (
        <NavLink
          key={tab.key}
          to={tab.to}
          end={tab.to === "/"}
          className={({ isActive }) => `bottom-nav-item ${isActive ? "bottom-nav-item--active" : ""}`}
        >
          <span className="bottom-nav-icon" aria-hidden="true">{tab.icon}</span>
          {t(`nav.${tab.key}`)}
        </NavLink>
      ))}
    </nav>
  );
}
