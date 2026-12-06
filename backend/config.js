const required = ["DATABASE_URL", "JWT_SECRET"];

for (const name of required) {
  if (!process.env[name]) {
    console.error(
      `${name} tanımlı değil. Lütfen backend/.env dosyasını kontrol edin.`,
    );
    process.exit(1);
  }
}

export const config = {
  port: Number(process.env.PORT) || 4000,
  databaseUrl: process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  osrmUrl: process.env.OSRM_URL || "https://router.project-osrm.org",
  smtpHost: process.env.SMTP_HOST || "localhost",
  smtpPort: Number(process.env.SMTP_PORT) || 1025,
  mailFrom: process.env.MAIL_FROM || "IşıkRide <no-reply@isikride.local>",
  // Gerçek SMTP sunucusu (Gmail, Brevo SMTP vb.) kullanıcı adı/şifre istiyorsa:
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpSecure: process.env.SMTP_SECURE === "true", // 465 portu için true; 587 (STARTTLS) için false
  // Brevo HTTP API anahtarı. Tanımlıysa mailler SMTP yerine HTTPS ile gider
  // (Render'ın ücretsiz planı dışarıya SMTP portlarını kapattığı için canlıda bu kullanılır).
  brevoApiKey: process.env.BREVO_API_KEY || "",
  brevoApiUrl: process.env.BREVO_API_URL || "https://api.brevo.com/v3/smtp/email",
  // EmailJS (HTTPS). Dördü de tanımlıysa mailler EmailJS'e bağlanan Gmail hesabından gider.
  // Google Cloud kurulumu gerektirmez; ücretsiz planda ayda 200 mail.
  emailjsServiceId: process.env.EMAILJS_SERVICE_ID || "",
  emailjsTemplateId: process.env.EMAILJS_TEMPLATE_ID || "",
  emailjsPublicKey: process.env.EMAILJS_PUBLIC_KEY || "",
  emailjsPrivateKey: process.env.EMAILJS_PRIVATE_KEY || "",
  emailjsUrl: process.env.EMAILJS_URL || "https://api.emailjs.com/api/v1.0/email/send",
  // Gmail API (HTTPS). Üçü de tanımlıysa mailler Gmail hesabından gider; okul sunucuları
  // Gmail'in imzalı maillerine güvendiği için gelen kutusuna düşer. Render ücretsiz planda çalışır.
  gmailClientId: process.env.GMAIL_CLIENT_ID || "",
  gmailClientSecret: process.env.GMAIL_CLIENT_SECRET || "",
  gmailRefreshToken: process.env.GMAIL_REFRESH_TOKEN || "",
  gmailTokenUrl: process.env.GMAIL_TOKEN_URL || "https://oauth2.googleapis.com/token",
  gmailSendUrl: process.env.GMAIL_SEND_URL || "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
  apiUrl: process.env.API_URL || `http://localhost:${Number(process.env.PORT) || 4000}`,
  appUrl: process.env.APP_URL || "http://localhost:5173",
};
