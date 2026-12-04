import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import tr from "./locales/tr.json";
import en from "./locales/en.json";
import ar from "./locales/ar.json";
import fa from "./locales/fa.json";
import de from "./locales/de.json";
import fr from "./locales/fr.json";
import es from "./locales/es.json";
import ru from "./locales/ru.json";
import az from "./locales/az.json";
import zh from "./locales/zh.json";
import ja from "./locales/ja.json";

// Desteklenen diller. Yeni dil eklemek için:
// 1) locales/xx.json dosyasını tr.json'dan kopyalayıp çevir, 2) aşağıya import + satır ekle.
// rtl: Arapça ve Farsça yazı olarak sağdan sola yazılır; sayfa DÜZENİ ise
// her dilde aynı kalır (menüler, profil vb. yer değiştirmez).
// locale: tarih/saat biçimi için kullanılan yerel ayar.
export const LANGUAGES = [
  { code: "tr", name: "Türkçe", dir: "ltr", locale: "tr-TR", messages: tr },
  { code: "en", name: "English", dir: "ltr", locale: "en-GB", messages: en },
  { code: "ar", name: "العربية", dir: "rtl", locale: "ar", messages: ar },
  { code: "fa", name: "فارسی", dir: "rtl", locale: "fa-IR", messages: fa },
  { code: "az", name: "Azərbaycanca", dir: "ltr", locale: "az-AZ", messages: az },
  { code: "de", name: "Deutsch", dir: "ltr", locale: "de-DE", messages: de },
  { code: "fr", name: "Français", dir: "ltr", locale: "fr-FR", messages: fr },
  { code: "es", name: "Español", dir: "ltr", locale: "es-ES", messages: es },
  { code: "ru", name: "Русский", dir: "ltr", locale: "ru-RU", messages: ru },
  { code: "zh", name: "中文", dir: "ltr", locale: "zh-CN", messages: zh },
  { code: "ja", name: "日本語", dir: "ltr", locale: "ja-JP", messages: ja }
];

const STORAGE_KEY = "isikride_lang";

function findLanguage(code) {
  return LANGUAGES.find((l) => l.code === code);
}

// Önce kayıtlı seçim, yoksa tarayıcı dili, o da desteklenmiyorsa Türkçe.
function initialLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (findLanguage(saved)) return saved;
  } catch {
    // localStorage kapalı olabilir; devam et.
  }
  const browser = (navigator.language || "tr").toLowerCase().split("-")[0];
  return findLanguage(browser) ? browser : "tr";
}

const resources = Object.fromEntries(
  LANGUAGES.map((l) => [l.code, { translation: l.messages }])
);

i18n.use(initReactI18next).init({
  resources,
  lng: initialLanguage(),
  fallbackLng: "tr", // bir çeviri eksikse Türkçesi gösterilir
  interpolation: { escapeValue: false } // React zaten XSS'e karşı kaçış yapıyor
});

// <html lang="..."> dile göre güncellensin (ekran okuyucular ve yazı tipi için).
// dir bilerek hep "ltr": sayfa düzeni aynalanmaz, Arapça/Farsça metinler
// tarayıcının kendi yazı yönü kuralıyla zaten sağdan sola okunur.
function applyDocumentLanguage(code) {
  const lang = findLanguage(code) || LANGUAGES[0];
  document.documentElement.lang = lang.code;
  document.documentElement.dir = "ltr";
  document.documentElement.classList.toggle("lang-rtl-script", lang.dir === "rtl");
}

applyDocumentLanguage(i18n.language);
i18n.on("languageChanged", (code) => {
  applyDocumentLanguage(code);
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // yok say
  }
});

// Tarih/saat biçimlendirmesinde kullanılacak yerel ayar.
export function currentLocale() {
  return (findLanguage(i18n.language) || LANGUAGES[0]).locale;
}

export default i18n;
