// E-posta gönderme servisi (SDD: INotificationService).
// Geliştirmede Mailpit'e (sahte posta kutusu, http://localhost:8025) gönderir.
// Canlıda iki seçenek var:
//   1) BREVO_API_KEY tanımlıysa Brevo'nun HTTP API'si (HTTPS, 443) kullanılır.
//      Render'ın ücretsiz planı SMTP portlarını kapattığı için canlıda bu yol kullanılır.
//   2) Değilse SMTP: SMTP_HOST/SMTP_PORT, gerekirse SMTP_USER/SMTP_PASS ve SMTP_SECURE.
import nodemailer from "nodemailer";
import { config } from "../config.js";

const transporter = nodemailer.createTransport({
  host: config.smtpHost,
  port: config.smtpPort,
  secure: config.smtpSecure, // Mailpit şifresiz; 465 için true, 587 (STARTTLS) için false
  ...(config.smtpUser ? { auth: { user: config.smtpUser, pass: config.smtpPass } } : {}),
});

// "IşıkRide <no-reply@ornek.com>" → { name: "IşıkRide", email: "no-reply@ornek.com" }
function parseAddress(value) {
  const match = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(value);
  if (match) return { name: match[1].replace(/^"|"$/g, "") || undefined, email: match[2].trim() };
  return { email: value.trim() };
}

async function sendWithBrevo({ to, subject, text, html }) {
  const res = await fetch(config.brevoApiUrl, {
    method: "POST",
    headers: {
      "api-key": config.brevoApiKey,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: parseAddress(config.mailFrom),
      to: [{ email: to }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Brevo ${res.status}: ${detail.slice(0, 200)}`);
  }
}

// Mail gönderir. Başarılıysa true, gönderilemezse false (hata fırlatmaz:
// mail sunucusu çöktü diye kayıt gibi asıl işlemler başarısız olmasın).
export async function sendMail({ to, subject, text, html }) {
  try {
    if (config.brevoApiKey) {
      await sendWithBrevo({ to, subject, text, html });
    } else {
      await transporter.sendMail({ from: config.mailFrom, to, subject, text, html });
    }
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

export function signupCodeEmail(fullName, code, minutes) {
  return {
    subject: `IşıkRide · Doğrulama kodun: ${code}`,
    text:
      `Merhaba ${fullName},\n\n` +
      `IşıkRide hesabını oluşturmak için doğrulama kodun: ${code}\n\n` +
      `Kod ${minutes} dakika geçerlidir. Bu kaydı sen yapmadıysan bu e-postayı yok sayabilirsin.`,
    html:
      `<p>Merhaba ${escapeHtml(fullName)},</p>` +
      "<p>IşıkRide hesabını oluşturmak için doğrulama kodun:</p>" +
      `<p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#16315b">${code}</p>` +
      `<p style="color:#666">Kod ${minutes} dakika geçerlidir. Bu kaydı sen yapmadıysan bu e-postayı yok sayabilirsin.</p>`,
  };
}

export function resetPasswordEmail(fullName, link) {
  return {
    subject: "IşıkRide · Şifre sıfırlama",
    text:
      `Merhaba ${fullName},\n\n` +
      `Şifreni sıfırlamak için bu bağlantıyı aç:\n${link}\n\n` +
      "Bağlantı 30 dakika geçerlidir ve bir kez kullanılabilir. Bu isteği sen yapmadıysan " +
      "bu e-postayı yok say; şifren değişmez.",
    html:
      `<p>Merhaba ${escapeHtml(fullName)},</p>` +
      "<p>Şifreni sıfırlamak için aşağıdaki butona tıkla:</p>" +
      `<p><a href="${link}" style="background:#1d5bc6;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Şifremi sıfırla</a></p>` +
      "<p style=\"color:#666\">Bağlantı 30 dakika geçerlidir ve bir kez kullanılabilir. " +
      "Bu isteği sen yapmadıysan bu e-postayı yok say; şifren değişmez.</p>",
  };
}

export function passwordChangedEmail(fullName) {
  return {
    subject: "IşıkRide · Şifren değiştirildi",
    text:
      `Merhaba ${fullName},\n\nIşıkRide şifren az önce değiştirildi ve açık olan bütün oturumların kapatıldı.\n\n` +
      "Bu değişikliği sen yapmadıysan hemen yöneticiyle iletişime geç.",
    html:
      `<p>Merhaba ${escapeHtml(fullName)},</p>` +
      "<p>IşıkRide şifren az önce değiştirildi ve açık olan bütün oturumların kapatıldı.</p>" +
      "<p><strong>Bu değişikliği sen yapmadıysan hemen yöneticiyle iletişime geç.</strong></p>",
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