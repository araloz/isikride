import { authenticateToken } from "../utils/authenticate.js";

// "Authorization: Bearer <token>" başlığını okuyup kullanıcıyı doğrular (asıl kontrol utils/authenticate.js'te).
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;

  const result = await authenticateToken(token);
  if (!result.user) {
    return res.status(result.status).json({ error: result.error, code: result.code });
  }

  req.user = result.user;
  next();
}
