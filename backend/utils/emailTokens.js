import crypto from "node:crypto";

// Kodun SHA-256 özeti (veritabanında bu saklanır).
export function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Yeni tek kullanımlık kod üretir ve kaydeder. Aynı amaçla önceden verilmiş,
// henüz kullanılmamış kodlar geçersiz olur (en son gönderilen mail geçerli olsun).
// Dönüş: kodun KENDİSİ (sadece maile konur, hiçbir yerde saklanmaz).
export async function createEmailToken(db, userId, purpose, ttlMinutes) {
  await db.query(
    `UPDATE email_tokens SET used_at = now()
     WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL`,
    [userId, purpose],
  );

  const token = crypto.randomBytes(32).toString("base64url");
  await db.query(
    `INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(mins => $4))`,
    [userId, purpose, hashToken(token), ttlMinutes],
  );
  return token;
}

// Kodu kullanır: geçerliyse (doğru amaç, kullanılmamış, süresi dolmamış) "kullanıldı"
// işaretler ve sahibinin id'sini döndürür; değilse null.
// Tek bir UPDATE ile yapılır: aynı kod aynı anda iki kez kullanılamaz.
export async function consumeEmailToken(db, token, purpose) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;

  const result = await db.query(
    `UPDATE email_tokens SET used_at = now()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [hashToken(token), purpose],
  );
  return result.rows[0]?.user_id ?? null;
}