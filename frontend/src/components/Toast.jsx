import { useEffect } from "react";

// Ekranın altında birkaç saniye görünen küçük bilgi mesajı.
// message boşsa hiçbir şey göstermez; süre dolunca onClose çağrılır.
export default function Toast({ message, onClose }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, 2500);
    return () => clearTimeout(timer);
  }, [message, onClose]);

  if (!message) return null;
  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
}
