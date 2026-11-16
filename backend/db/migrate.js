import fs from "node:fs";

import { pool } from "../db.js";

const migrationsDir = new URL("./migrations/", import.meta.url);

await pool.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name   TEXT PRIMARY KEY,
    run_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )
`);

const result = await pool.query("SELECT name FROM schema_migrations");
const alreadyRun = result.rows.map((row) => row.name);

const files = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

for (const file of files) {
  if (alreadyRun.includes(file)) {
    console.log(`${file} zaten çalıştırılmış, atlanıyor.`);
    continue;
  }

  const sql = fs.readFileSync(new URL(file, migrationsDir), "utf-8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
      file,
    ]);
    await client.query("COMMIT");
    console.log(`${file} başarıyla çalıştırıldı.`);
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(`${file} çalıştırılırken hata oluştu: ${err.message}`);
    process.exitCode = 1;
    break;
  } finally {
    client.release();
  }
}
await pool.end();
