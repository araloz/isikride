// requireAuth'tan SONRA kullanılır: giriş yapmış kullanıcının admin olup olmadığına bakar (RBAC).
export function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ error: "Bu işlem için yönetici yetkisi gerekiyor.", code: "ADMIN_REQUIRED" });
  }
  next();
}