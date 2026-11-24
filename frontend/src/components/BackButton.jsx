import { useLocation, useNavigate } from "react-router-dom";

// "‹" geri butonu. Sayfa doğrudan açıldıysa (geçmiş yoksa) ana sayfaya gider.
export default function BackButton({ className = "" }) {
  const navigate = useNavigate();
  const location = useLocation();

  function handleClick() {
    // React Router, uygulama içinde gezinilmeden açılan ilk sayfaya "default" key verir.
    if (location.key === "default") {
      navigate("/", { replace: true });
    } else {
      navigate(-1);
    }
  }

  return (
    <button type="button" className={`back-button ${className}`} onClick={handleClick} aria-label="Geri">
      ‹
    </button>
  );
}
