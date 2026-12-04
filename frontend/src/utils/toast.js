// Uygulama genelinde kısa bilgi mesajı (toast) göstermek için küçük bir yardımcı.
// Kullanım: showToast("İlanın yayınlandı!", "success")  →  türler: "info" | "success" | "error"
// Mesajı ekrana <Toaster /> bileşeni (main.jsx'te bir kez eklenir) çizer.

let listener = null;

export function showToast(message, type = "info") {
  if (listener) listener({ message, type, id: Date.now() });
}

export function subscribeToast(fn) {
  listener = fn;
  return () => {
    if (listener === fn) listener = null;
  };
}
