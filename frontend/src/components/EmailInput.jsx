import Input from "./Input.jsx";
import { isUniversityEmail } from "../utils/validation.js";

// Üniversite e-postası alanı: yazarken alan adını canlı kontrol eder.
export default function EmailInput({ value, onChange }) {
  let hint = "";
  let hintType = "";
  if (value.trim() !== "") {
    if (isUniversityEmail(value.trim())) {
      hint = "✓ Geçerli Işık Üniversitesi adresi";
      hintType = "success";
    } else {
      hint = "⚠ Sadece @isik.edu.tr veya @isikun.edu.tr adresleri kabul edilir.";
      hintType = "error";
    }
  }

  return (
    <Input
      label="Üniversite e-postası"
      id="email"
      type="email"
      icon="✉"
      autoComplete="email"
      placeholder="ad.soyad@isik.edu.tr"
      value={value}
      onChange={onChange}
      hint={hint}
      hintType={hintType}
      required
    />
  );
}
