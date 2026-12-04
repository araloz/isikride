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
};
