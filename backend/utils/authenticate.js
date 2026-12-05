// Giriş kartını (JWT) doğrulayıp kullanıcının GÜNCEL durumunu veritabanından kontrol eder.
// Hem HTTP istekleri (middleware/requireAuth.js) hem de WebSocket bağlantıları (realtime/socket.js)
// aynı kontrolden geçsin diye tek yerde.
// Dönüş: { user: { id, role, emailVerified } }  ya da  { status, error, code }
import { verifyToken } from "./token.js";
import { pool } from "../db.js";

export async function authenticateToken(token) {
  if (!token) {
    return { status: 401, error: "Giriş yapmanız gerekiyor.", code: "AUTH_REQUIRED" };
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch (err) {
    return { status: 401, error: "Oturum geçersiz veya süresi dolmuş.", code: "SESSION_INVALID" };
  }

  // Token 7 gün geçerli; bu sürede kullanıcı silinmiş, askıya alınmış ya da rolü
  // değişmiş olabilir. Bu yüzden güncel durumu her seferinde veritabanından okuyoruz.
  const result = await pool.query(
    "SELECT id, role, email_verified, suspended_at, password_changed_at FROM users WHERE id = $1",
    [payload.sub],
  );
  const user = result.rows[0];

  if (!user) {
    return { status: 401, error: "Oturum geçersiz veya süresi dolmuş.", code: "SESSION_INVALID" };
  }
  // Şifre bu kart verildikten SONRA değiştiyse kart geçersiz (çalınmış oturumlar kapansın).
  if (user.password_changed_at && Math.floor(user.password_changed_at.getTime() / 1000) > payload.iat) {
    return { status: 401, error: "Şifren değiştiği için tekrar giriş yapman gerekiyor.", code: "PASSWORD_CHANGED" };
  }
  if (user.suspended_at) {
    return { status: 403, error: "Hesabın askıya alındı. Destek için yöneticiyle iletişime geç.", code: "ACCOUNT_SUSPENDED" };
  }

  return { user: { id: user.id, role: user.role, emailVerified: user.email_verified } };
}
