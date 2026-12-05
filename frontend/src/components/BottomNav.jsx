import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUnreadChats } from "../hooks/useUnreadChats.js";

// Giriş yapılmış ekranların altındaki sabit menü.
const TABS = [
  { key: "home", icon: "⌂", to: "/" },
  { key: "search", icon: "⚲", to: "/search" },
  { key: "post", icon: "+", to: "/rides/new" },
  { key: "chats", icon: "✉", to: "/chats" },
  { key: "myRides", icon: "☰", to: "/my-rides" },
  { key: "profile", icon: "☺", to: "/profile" }
];

export default function BottomNav() {
  const { t } = useTranslation();
  const unread = useUnreadChats();

  return (
    <nav className="bottom-nav" aria-label={t("nav.menu")}>
      {TABS.map((tab) => (
        <NavLink
          key={tab.key}
          to={tab.to}
          end={tab.to === "/"}
          className={({ isActive }) => `bottom-nav-item ${isActive ? "bottom-nav-item--active" : ""}`}
        >
          <span className="bottom-nav-icon" aria-hidden="true">
            {tab.icon}
            {tab.key === "chats" && unread > 0 && (
              <span className="nav-badge">{unread > 9 ? "9+" : unread}</span>
            )}
          </span>
          {t(`nav.${tab.key}`)}
          {tab.key === "chats" && unread > 0 && (
            <span className="visually-hidden">{t("chat.unread", { count: unread })}</span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
