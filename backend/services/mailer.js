// E-posta gönderme servisi (SDD: INotificationService).
// Geliştirmede Mailpit'e (sahte posta kutusu, http://localhost:8025) gönderir.
// Canlıda dört seçenek var (öncelik sırasıyla):
//   0) EMAILJS_SERVICE_ID + EMAILJS_TEMPLATE_ID + EMAILJS_PUBLIC_KEY + EMAILJS_PRIVATE_KEY tanımlıysa
//      EmailJS REST API (HTTPS). Mail, EmailJS paneline bağlanan Gmail hesabından çıkar.
//      Şablonda alıcı {{to_email}}, konu {{subject}}, içerik {{{html}}} olmalı.
//   1) GMAIL_CLIENT_ID + GMAIL_CLIENT_SECRET + GMAIL_REFRESH_TOKEN tanımlıysa Gmail API (HTTPS, 443).
//      Mail gerçekten Gmail hesabından çıkar; okul sunucuları güvenir. Render ücretsiz planda çalışır.
//   2) BREVO_API_KEY tanımlıysa Brevo'nun HTTP API'si (HTTPS, 443). Gönderici, Brevo'da
//      doğrulanmış kendi alan adından olmalı; @icloud.com / @gmail.com gibi adresler okulda takılır.
//   3) Değilse SMTP: SMTP_HOST/SMTP_PORT, gerekirse SMTP_USER/SMTP_PASS ve SMTP_SECURE.
//      (Render'ın ücretsiz planı SMTP portlarını kapattığı için canlıda bu yol çalışmaz.)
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

// Gmail API: OAuth yenileme anahtarıyla kısa ömürlü erişim anahtarı alınır (1 saat, önbellekte tutulur),
// mail RFC 822 formatında hazırlanıp base64url olarak gönderilir.
const mimeBuilder = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
let gmailAccess = { token: "", expiresAt: 0 };

async function gmailAccessToken() {
  if (gmailAccess.token && Date.now() < gmailAccess.expiresAt - 60_000) return gmailAccess.token;
  const res = await fetch(config.gmailTokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.gmailClientId,
      client_secret: config.gmailClientSecret,
      refresh_token: config.gmailRefreshToken,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`Gmail yetki hatası ${res.status}: ${data.error || ""} ${data.error_description || ""}`.trim());
  }
  gmailAccess = { token: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return gmailAccess.token;
}

async function sendWithGmail({ to, subject, text, html }) {
  const { message } = await mimeBuilder.sendMail({ from: config.mailFrom, to, subject, text, html });
  const raw = Buffer.from(message).toString("base64url");
  const token = await gmailAccessToken();
  const res = await fetch(config.gmailSendUrl, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    if (res.status === 401) gmailAccess = { token: "", expiresAt: 0 };
    const detail = await res.text().catch(() => "");
    throw new Error(`Gmail ${res.status}: ${detail.slice(0, 200)}`);
  }
}

// EmailJS: şablon değişkenleriyle gönderilir. Sunucudan çağrı için EmailJS panelinde
// Account → Security → "Allow EmailJS API for non-browser applications" açık olmalı.
async function sendWithEmailJs({ to, subject, text, html }) {
  const res = await fetch(config.emailjsUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      service_id: config.emailjsServiceId,
      template_id: config.emailjsTemplateId,
      user_id: config.emailjsPublicKey,
      accessToken: config.emailjsPrivateKey,
      template_params: { to_email: to, subject, html, text },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`EmailJS ${res.status}: ${detail.slice(0, 200)}`);
  }
}

const useEmailJs = Boolean(
  config.emailjsServiceId && config.emailjsTemplateId && config.emailjsPublicKey && config.emailjsPrivateKey,
);
const useGmail = Boolean(config.gmailClientId && config.gmailClientSecret && config.gmailRefreshToken);
console.log(`Mail gönderim yolu: ${useEmailJs ? "EmailJS" : useGmail ? "Gmail API" : config.brevoApiKey ? "Brevo API" : `SMTP (${config.smtpHost}:${config.smtpPort})`}, gönderen: ${config.mailFrom}`);

// Mail gönderir. Başarılıysa true, gönderilemezse false (hata fırlatmaz:
// mail sunucusu çöktü diye kayıt gibi asıl işlemler başarısız olmasın).
export async function sendMail({ to, subject, text, html }) {
  try {
    if (useEmailJs) {
      await sendWithEmailJs({ to, subject, text, html });
    } else if (useGmail) {
      await sendWithGmail({ to, subject, text, html });
    } else if (config.brevoApiKey) {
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