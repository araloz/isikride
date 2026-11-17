// variant: "primary" (dolu mavi) ya da "outline" (çerçeveli).
// loading true iken buton pasif olur ve "Gönderiliyor..." yazar.
export default function Button({
  children,
  variant = "primary",
  loading = false,
  disabled = false,
  type = "button",
  ...rest
}) {
  return (
    <button
      type={type}
      className={`btn btn--${variant}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? "Gönderiliyor..." : children}
    </button>
  );
}
