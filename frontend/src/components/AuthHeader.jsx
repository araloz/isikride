import { Link } from "react-router-dom";
import LanguageSwitcher from "./LanguageSwitcher.jsx";

// Login ve Register sayfalarının üstündeki başlık: logo (public/favicon.svg) + "IşıkRide" yazısı.
export default function AuthHeader({ subtitle }) {
  return (
    <header className="auth-header">
      <div className="auth-header-lang">
        <LanguageSwitcher variant="dark" />
      </div>
      {/* Logoya dokununca tanıtım sayfasına dönülür. */}
      <Link to="/welcome" className="brand-lockup">
        <img className="brand-logo" src="/favicon.svg" alt="" width="56" height="56" />
        <h1 className="auth-header-title">
          Işık<span className="brand-accent">Ride</span>
        </h1>
      </Link>
      {subtitle && <p className="auth-header-subtitle">{subtitle}</p>}
    </header>
  );
}
