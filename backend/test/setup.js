// Testlerden ÖNCE bir kez çalışır (npm test → node --import ./test/setup.js).
// 1) Ayrı bir test veritabanını (isikride_test) sıfırdan kurar ve tabloları oluşturur.
// 2) Mailleri gerçekten göndermek yerine yakalayan sahte bir mail sunucusu açar.
// 3) Uygulamanın ayarlarını (DATABASE_URL, JWT_SECRET...) test için değiştirir.
// Asıl veritabanına ve canlı siteye DOKUNMAZ.
import fs from "node:fs";
import http from "node:http";
import pg from "pg";

// ---- 1) Test veritabanı ----
const baseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!baseUrl) {
  console.error("DATABASE_URL tanımlı değil (backend/.env). Test veritabanının adresi buradan türetilir.");
  process.exit(1);
}
const testUrl = new URL(baseUrl);
const testDbName = process.env.TEST_DATABASE_URL ? testUrl.pathname.slice(1) : "isikride_test";
testUrl.pathname = `/${testDbName}`;

// Güvenlik: adı "_test" ile bitmeyen bir veritabanı asla silinmez.
if (!testDbName.endsWith("_test")) {
  console.error(`Test veritabanının adı "_test" ile bitmeli (şu an: ${testDbName}).`);
  process.exit(1);
}

const admin = new pg.Client({ connectionString: baseUrl });
try {
  await admin.connect();
} catch (err) {
  console.error(`Veritabanına bağlanılamadı (${err.message}). Docker'daki Postgres açık mı?`);
  process.exit(1);
}
await admin.query(`DROP DATABASE IF EXISTS ${testDbName} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${testDbName}`);
await admin.end();

// Tablolar: db/migrations içindeki bütün dosyalar sırayla.
const migrationsDir = new URL("../db/migrations/", import.meta.url);
const db = new pg.Client({ connectionString: testUrl.toString() });
await db.connect();
for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
  await db.query(fs.readFileSync(new URL(file, migrationsDir), "utf-8"));
}
await db.end();

// ---- 2) Sahte mail sunucusu ----
// Uygulama mailleri EmailJS'e gönderiyormuş gibi buraya yollar; biz de içeriğini okuruz
// (ör. kayıttaki 6 haneli kodu bulmak için).
globalThis.sentMails = [];
const mailServer = http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    const params = JSON.parse(body).template_params;
    globalThis.sentMails.push({ to: params.to_email, subject: params.subject, text: params.text });
    res.end("OK");
  });
});
await new Promise((resolve) => mailServer.listen(0, "127.0.0.1", resolve));
mailServer.unref();

// ---- 3) Test ayarları ----
process.env.DATABASE_URL = testUrl.toString();
process.env.JWT_SECRET = "test-secret";
process.env.OSRM_URL = "http://127.0.0.1:9"; // rota servisi yok → uygulama tahmini mesafeyi kullanır
process.env.EMAILJS_URL = `http://127.0.0.1:${mailServer.address().port}`;
process.env.EMAILJS_SERVICE_ID = "test";
process.env.EMAILJS_TEMPLATE_ID = "test";
process.env.EMAILJS_PUBLIC_KEY = "test";
process.env.EMAILJS_PRIVATE_KEY = "test";
for (const name of ["GMAIL_CLIENT_ID", "GMAIL_CLIENT_SECRET", "GMAIL_REFRESH_TOKEN", "BREVO_API_KEY"]) {
  delete process.env[name];
}
