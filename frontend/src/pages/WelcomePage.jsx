import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import LanguageSwitcher from "../components/LanguageSwitcher.jsx";
import "../styles/welcome.css";

// Giriş yapmamış kişinin ilk gördüğü tanıtım sayfası: uygulamanın ne işe yaradığını
// anlatır (canlı veri göstermez) ve her bölümde giriş / kayıt bağlantısı sunar.

const STEPS = ["join", "find", "ride"];
const FEATURES = ["verified", "live", "chat", "free", "rating", "safety"];

function Brand() {
  return (
    <Link to="/welcome" className="welcome-brand">
      <img src="/favicon.svg" alt="" width="46" height="46" />
      <span>
        Işık<span className="welcome-brand-accent">Ride</span>
      </span>
    </Link>
  );
}

function AuthButtons({ inverted = false }) {
  const { t } = useTranslation();
  return (
    <div className="welcome-actions">
      <Link to="/login" className={`welcome-btn ${inverted ? "welcome-btn--light" : "welcome-btn--primary"}`}>
        {t("welcome.login")}
      </Link>
      <Link to="/register" className={`welcome-btn ${inverted ? "welcome-btn--ghost-light" : "welcome-btn--ghost"}`}>
        {t("welcome.register")}
      </Link>
    </div>
  );
}

export default function WelcomePage() {
  const { t } = useTranslation();

  return (
    <div className="welcome">
      <header className="welcome-top">
        <Brand />
        <div className="welcome-top-end">
          <LanguageSwitcher />
          <Link to="/login" className="welcome-top-login">{t("welcome.login")}</Link>
        </div>
      </header>

      <main>
        <section className="welcome-hero">
          <div className="welcome-hero-text">
            <p className="welcome-eyebrow">{t("welcome.eyebrow")}</p>
            <h1 className="welcome-title">{t("welcome.title")}</h1>
            <p className="welcome-lead">{t("welcome.lead")}</p>
            <AuthButtons />
            <p className="welcome-note">{t("auth.footnote")}</p>
          </div>
          <HeroArt />
        </section>

        <section className="welcome-section" aria-labelledby="welcome-how">
          <h2 id="welcome-how" className="welcome-h2">{t("welcome.howTitle")}</h2>
          <ol className="welcome-steps">
            {STEPS.map((key, index) => (
              <li key={key} className="welcome-step">
                <span className="welcome-step-num" aria-hidden="true">{index + 1}</span>
                <h3>{t(`welcome.steps.${key}.title`)}</h3>
                <p>{t(`welcome.steps.${key}.text`)}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="welcome-section" aria-labelledby="welcome-features">
          <h2 id="welcome-features" className="welcome-h2">{t("welcome.featuresTitle")}</h2>
          <ul className="welcome-features">
            {FEATURES.map((key) => (
              <li key={key} className="welcome-feature">
                <span className={`welcome-icon welcome-icon--${key}`} aria-hidden="true">
                  <FeatureIcon name={key} />
                </span>
                <div>
                  <h3>{t(`welcome.features.${key}.title`)}</h3>
                  <p>{t(`welcome.features.${key}.text`)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="welcome-cta">
          <img src="/favicon.svg" alt="" width="56" height="56" className="welcome-cta-logo" />
          <h2>{t("welcome.ctaTitle")}</h2>
          <p>{t("welcome.ctaText")}</p>
          <AuthButtons inverted />
        </section>
      </main>

      <footer className="welcome-footer">
        <Brand />
        <p>{t("welcome.footer")}</p>
      </footer>
    </div>
  );
}

// Logodaki fikrin büyüğü: iki kişilik araba, kampüsten yıldıza kıvrılan yolda.
function HeroArt() {
  const road = "M-10 262 C90 262 300 250 292 190 C284 132 96 160 104 104 C110 66 196 72 214 56";
  return (
    <div className="welcome-hero-art" aria-hidden="true">
      <svg viewBox="0 0 360 300" role="presentation">
        <defs>
          <clipPath id="welcome-art-clip">
            <rect width="360" height="300" rx="36" />
          </clipPath>
        </defs>
        <g clipPath="url(#welcome-art-clip)">
          <rect width="360" height="300" fill="#2a3f8f" />
          <circle cx="310" cy="30" r="90" fill="#ffffff" opacity="0.06" />
          <circle cx="20" cy="300" r="110" fill="#5b6cf9" opacity="0.55" />
          <circle cx="222" cy="40" r="40" fill="#ffb422" opacity="0.18" />
          <g fill="#ffffff" opacity="0.5">
            <circle cx="60" cy="48" r="2.5" />
            <circle cx="300" cy="110" r="2" />
            <circle cx="150" cy="30" r="2" />
            <circle cx="40" cy="150" r="2" />
          </g>
          <path d={road} fill="none" stroke="#ffffff" strokeWidth="26" strokeLinecap="round" />
          <path d={road} fill="none" stroke="#2a3f8f" strokeWidth="4" strokeDasharray="12 12" />
          <path d="M222 14 L229 33 L248 40 L229 47 L222 66 L215 47 L196 40 L215 33 Z" fill="#ffb422" />
          <circle cx="52" cy="262" r="11" fill="#9fe3c5" stroke="#2a3f8f" strokeWidth="4" />
          <g transform="translate(112 188) scale(0.9)">
            <path
              d="M16 80 L16 66 Q16 60 24 58 L36 56 L46 42 Q49 38 55 38 L78 38 Q84 38 88 44 L96 56 Q104 58 104 66 L104 80 Z"
              fill="#5b6cf9"
              stroke="#2a3f8f"
              strokeWidth="6"
              strokeLinejoin="round"
            />
            <path d="M42 56 L50 44 Q51 43 54 43 L66 43 L66 56 Z" fill="#eceeff" />
            <path d="M70 43 L79 43 Q82 43 84 46 L91 56 L70 56 Z" fill="#eceeff" />
            <circle cx="57" cy="51" r="5.5" fill="#ffb422" />
            <circle cx="78" cy="51" r="5.5" fill="#9fe3c5" />
            <circle cx="36" cy="82" r="11" fill="#16315b" stroke="#2a3f8f" strokeWidth="5" />
            <circle cx="84" cy="82" r="11" fill="#16315b" stroke="#2a3f8f" strokeWidth="5" />
          </g>
        </g>
      </svg>
    </div>
  );
}

// Basit çizgi ikonlar (24x24, renk CSS'ten gelir).
function FeatureIcon({ name }) {
  const common = {
    width: 24,
    height: 24,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round"
  };
  switch (name) {
    case "verified":
      return (
        <svg {...common}>
          <path d="M12 3 L19 6 V11 C19 15.5 16 19 12 21 C8 19 5 15.5 5 11 V6 Z" />
          <path d="M9 12 L11 14 L15 10" />
        </svg>
      );
    case "live":
      return (
        <svg {...common}>
          <path d="M12 21 C12 21 5 14.5 5 9.5 A7 7 0 0 1 19 9.5 C19 14.5 12 21 12 21 Z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </svg>
      );
    case "chat":
      return (
        <svg {...common}>
          <path d="M4 5 H20 V16 H10 L6 20 V16 H4 Z" />
          <path d="M8 9.5 H16 M8 12.5 H13" />
        </svg>
      );
    case "free":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M9.5 9.5 C9.5 8 14.5 8 14.5 10 C14.5 12 9.5 12 9.5 14 C9.5 16 14.5 16 14.5 14.5 M12 6.5 V8 M12 16 V17.5" />
        </svg>
      );
    case "rating":
      return (
        <svg {...common}>
          <path d="M12 3.5 L14.6 8.8 L20.4 9.6 L16.2 13.6 L17.2 19.4 L12 16.7 L6.8 19.4 L7.8 13.6 L3.6 9.6 L9.4 8.8 Z" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M5 21 V4" />
          <path d="M5 4 H17 L15 8 L17 12 H5" />
        </svg>
      );
  }
}
