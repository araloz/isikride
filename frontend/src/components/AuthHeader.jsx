// Login ve Register sayfalarının üstündeki lacivert "IR" logolu başlık.
export default function AuthHeader({ subtitle }) {
  return (
    <header className="auth-header">
      <div className="logo" aria-hidden="true">IR</div>
      <h1 className="auth-header-title">IşıkRide</h1>
      {subtitle && <p className="auth-header-subtitle">{subtitle}</p>}
    </header>
  );
}
