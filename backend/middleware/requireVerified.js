// requireAuth'tan SONRA kullanılır: e-posta adresi doğrulanmamış kullanıcı bu işlemi yapamaz.
// RAD: "%100 doğrulanmış öğrenci" — ilan vermek ve koltuk istemek için Işık e-postası doğrulanmış olmalı.
// 403 + code: frontend bu kodu görünce "Doğrulama mailini tekrar gönder" butonu gösterebilir.
export function requireVerified(req, res, next) {
  if (!req.user?.emailVerified) {
    return res.status(403).json({
      error: "Bu işlem için önce Işık Üniversitesi e-posta adresini doğrulaman gerekiyor.",
      code: "EMAIL_NOT_VERIFIED",
    });
  }
  next();
}
