// Etiketli metin kutusu. "hint" altta küçük bir mesaj gösterir;
// hintType "success" (yeşil), "error" (kırmızı) ya da boş (gri) olabilir.
export default function Input({ label, id, icon, hint, hintType, ...inputProps }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className={`field-box ${hintType ? `field-box--${hintType}` : ""}`}>
        {icon && <span className="field-icon" aria-hidden="true">{icon}</span>}
        <input id={id} className="field-input" {...inputProps} />
      </div>
      {hint && <p className={`field-hint ${hintType ? `field-hint--${hintType}` : ""}`}>{hint}</p>}
    </div>
  );
}
