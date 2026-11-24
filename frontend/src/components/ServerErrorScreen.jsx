import Button from "./Button.jsx";

// Açılışta backend'e ulaşılamazsa gösterilir. Oturum kapatılmaz;
// "Tekrar dene" aynı token ile kullanıcıyı yeniden yüklemeyi dener.
export default function ServerErrorScreen({ onRetry }) {
  return (
    <div className="center-screen">
      <div className="center-screen-icon" aria-hidden="true">⚠</div>
      <h1 className="center-screen-title">Sunucuya ulaşılamıyor</h1>
      <p className="center-screen-text">
        İnternet bağlantını kontrol et ya da biraz sonra tekrar dene.
      </p>
      <Button onClick={onRetry}>Tekrar dene</Button>
    </div>
  );
}
