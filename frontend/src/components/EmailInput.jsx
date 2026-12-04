import { useTranslation } from "react-i18next";
import Input from "./Input.jsx";
import { isUniversityEmail } from "../utils/validation.js";

// Üniversite e-postası alanı: yazarken alan adını canlı kontrol eder.
export default function EmailInput({ value, onChange }) {
  const { t } = useTranslation();
  let hint = "";
  let hintType = "";
  if (value.trim() !== "") {
    if (isUniversityEmail(value.trim())) {
      hint = t("auth.emailValid");
      hintType = "success";
    } else {
      hint = t("auth.emailInvalid");
      hintType = "error";
    }
  }

  return (
    <Input
      label={t("auth.email")}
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
