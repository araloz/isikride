import { useEffect, useState } from "react";
import { subscribeToast } from "../utils/toast.js";

// showToast() ile gönderilen mesajı birkaç saniye gösterir.
export default function Toaster() {
  const [toast, setToast] = useState(null);

  useEffect(() => subscribeToast(setToast), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!toast) return null;
  return (
    <div key={toast.id} className={`toast toast--${toast.type}`} role="status">
      {toast.message}
    </div>
  );
}
