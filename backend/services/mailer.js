// E-posta gönderme servisi (SDD: INotificationService).
// Geliştirmede Mailpit'e (sahte posta kutusu, http://localhost:8025) gönderir;
// gerçek sunucuda sadece .env'deki SMTP ayarları değişir.
import nodemailer from "nodemailer";
import { config } from "../config.js";

const transporter = nodemailer.createTransport({
  host: config.smtpHost,
  port: config.smtpPort,
  secure: false, // Mailpit şifresiz; gerçek SMTP'de 587 + STARTTLS kullanılır
});

// Mail gönderir. Başarılıysa true, gönderilemezse false (hata fırlatmaz:
// mail sunucusu çöktü diye kayıt gibi asıl işlemler başarısız olmasın).
export async function sendMail({ to, subject, text, html }) {
  try {
    await transporter.sendMail({ from: config.mailFrom, to, subject, text, html });
    return true;
  } catch (err) {
    console.error(`Mail gönderilemedi (${to}):`, err.message || err.code);
    return false;
  }
}

// ---- Şablonlar ----

export function verificationEmail(fullName, link) {
  return {
    subject: "IşıkRide · E-posta adresini doğrula",
    text:
      `Merhaba ${fullName},\n\n` +
      `IşıkRide hesabını etkinleştirmek için bu bağlantıyı aç:\n${link}\n\n` +
      "Bağlantı 24 saat geçerlidir. Bu kaydı sen yapmadıysan bu e-postayı yok sayabilirsin.",
    html:
      `<p>Merhaba ${escapeHtml(fullName)},</p>` +
      "<p>IşıkRide hesabını etkinleştirmek için aşağıdaki butona tıkla:</p>" +
      `<p><a href="${link}" style="background:#1d5bc6;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">E-postamı doğrula</a></p>` +
      "<p style=\"color:#666\">Bağlantı 24 saat geçerlidir. Bu kaydı sen yapmadıysan bu e-postayı yok sayabilirsin.</p>",
  };
}

// Kullanıcının yazdığı bir metni (ör. ad) HTML'e koymadan önce zararsız hale getirir.
function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}