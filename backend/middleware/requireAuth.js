import { verifyToken } from "../utils/token.js";
import { pool } from "../db.js";

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Giriş yapmanız gerekiyor." });
  }

  const token = header.slice("Bearer ".length);

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    return res.status(401).json({ error: "Oturum geçersiz veya süresi dolmuş." });
  }

  // Token 7 gün geçerli; bu sürede kullanıcı silinmiş, askıya alınmış ya da rolü
  // değişmiş olabilir. Bu yüzden güncel durumu her istekte veritabanından okuyoruz.
  const result = await pool.query(
    "SELECT id, role, suspended_at FROM users WHERE id = $1",
    [payload.sub],
  );
  const user = result.rows[0];

  if (!user) {
    return res.status(401).json({ error: "Oturum geçersiz veya süresi dolmuş." });
  }
  if (user.suspended_at) {
    return res.status(403).json({ error: "Hesabın askıya alındı. Destek için yöneticiyle iletişime geç." });
  }

  req.user = { id: user.id, role: user.role };
  next();
}