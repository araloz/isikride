// Denetim kaydı yazar (audit log).
//
// db: transaction içindeysek o transaction'ın client'ı, değilsek pool.
//     Böylece işlem geri alınırsa (ROLLBACK) kaydı da geri alınır: olmamış bir şey kaydedilmez.
// userId: işlemi yapan kullanıcı; sistemin kendi işlemleri için null.
// action: "kaynak.olay" biçiminde, ör. "booking.requested", "user.suspended".
// req: verilirse isteğin IP adresi de kaydedilir.
export async function logAction(db, { userId = null, action, details = {}, req = null }) {
  await db.query(
    `INSERT INTO audit_logs (user_id, action_type, details, ip_address)
     VALUES ($1, $2, $3, $4)`,
    [userId, action, details, req?.ip ?? null],
  );
}