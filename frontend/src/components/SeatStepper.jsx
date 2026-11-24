// Koltuk sayısı için "–  3  +" seçici. min/max dışına çıkılmaz.
export default function SeatStepper({ id, value, min, max, onChange }) {
  return (
    <div className="stepper" id={id}>
      <button
        type="button"
        className="stepper-button"
        aria-label="Bir azalt"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        –
      </button>
      <span className="stepper-value" aria-live="polite">{value}</span>
      <button
        type="button"
        className="stepper-button"
        aria-label="Bir artır"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
