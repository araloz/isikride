import { useCallback, useState } from "react";
import { NavLink } from "react-router-dom";
import Toast from "./Toast.jsx";

// Giriş yapılmış ekranların altındaki sabit menü.
// "to" olmayan sekmeler henüz hazır değil: tıklanınca "yakında" bilgisi çıkar.
const TABS = [
  { label: "Ana sayfa", icon: "⌂", to: "/" },
  { label: "Ara", icon: "⚲", soon: "Arama yakında" },
  { label: "İlan ver", icon: "+", to: "/rides/new" },
  { label: "Yolculuklarım", icon: "☰", soon: "Yolculuklarım yakında" },
  { label: "Profil", icon: "☺", to: "/profile" }
];

export default function BottomNav() {
  const [toast, setToast] = useState("");
  const closeToast = useCallback(() => setToast(""), []);

  return (
    <>
      <Toast message={toast} onClose={closeToast} />
      <nav className="bottom-nav" aria-label="Ana menü">
        {TABS.map((tab) =>
          tab.to ? (
            <NavLink
              key={tab.label}
              to={tab.to}
              end={tab.to === "/"}
              className={({ isActive }) =>
                `bottom-nav-item ${isActive ? "bottom-nav-item--active" : ""}`
              }
            >
              <span className="bottom-nav-icon" aria-hidden="true">{tab.icon}</span>
              {tab.label}
            </NavLink>
          ) : (
            <button
              key={tab.label}
              type="button"
              className="bottom-nav-item bottom-nav-item--soon"
              onClick={() => setToast(tab.soon)}
            >
              <span className="bottom-nav-icon" aria-hidden="true">{tab.icon}</span>
              {tab.label}
            </button>
          )
        )}
      </nav>
    </>
  );
}
