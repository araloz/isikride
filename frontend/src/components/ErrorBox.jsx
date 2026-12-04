// Backend'den gelen hata mesajını kırmızı kutuda gösterir.
export default function ErrorBox({ message }) {
  if (!message) return null;
  return (
    <div className="error-box" role="alert">
      {message}
    </div>
  );
}
