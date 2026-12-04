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
  apiUrl: process.env.API_URL || `http://localhost:${Number(process.env.PORT) || 4000}`,
  appUrl: process.env.APP_URL || "http://localhost:5173",
};
