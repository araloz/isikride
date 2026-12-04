import { verifyToken } from "../utils/token.js";
import { pool } from "../db.js";

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Giriş yapmanız gerekiyor.", code: "AUTH_REQUIRED" });
  }

  const token = header.slice("Bearer ".length);

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    return res.status(401).json({ error: "Oturum geçersiz veya süresi dolmuş.", code: "SESSION_INVALID" });
  }

  // Token 7 gün geçerli; bu sürede kullanıcı silinmiş, askıya alınmış ya da rolü
  // değişmiş olabilir. Bu yüzden güncel durumu her istekte veritabanından okuyoruz.
  const result = await pool.query(
    "SELECT id, role, email_verified, suspended_at, password_changed_at FROM users WHERE id = $1",
    [payload.sub],
  );
  const user = result.rows[0];

  if (!user) {
    return res.status(401).json({ error: "Oturum geçersiz veya süresi dolmuş.", code: "SESSION_INVALID" });
  }
  // Şifre bu kart verildikten SONRA değiştiyse kart geçersiz (çalınmış oturumlar kapansın).
  // payload.iat: kartın verildiği an (saniye). password_changed_at'i de saniyeye çeviriyoruz.
  if (user.password_changed_at && Math.floor(user.password_changed_at.getTime() / 1000) > payload.iat) {
    return res.status(401).json({ error: "Şifren değiştiği için tekrar giriş yapman gerekiyor.", code: "PASSWORD_CHANGED" });
  }
  if (user.suspended_at) {
    return res.status(403).json({ error: "Hesabın askıya alındı. Destek için yöneticiyle iletişime geç.", code: "ACCOUNT_SUSPENDED" });
  }

  req.user = { id: user.id, role: user.role, emailVerified: user.email_verified };
  next();
}