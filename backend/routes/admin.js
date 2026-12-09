import { Router } from "express";
import { pool } from "../db.js";
import { logAction } from "../utils/audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireAdmin } from "../middleware/requireAdmin.js";
import { UUID_REGEX } from "../utils/constants.js";
import { getTimeoutWorkerStatus } from "../workers/timeoutWorker.js";

const router = Router();

// Bu dosyadaki her adres: önce giriş, sonra admin kontrolü (UC-08).
router.use(requireAuth, requireAdmin);

// GET /api/admin/stats → panelin üstündeki sayılar (Mockup S12)
router.get("/stats", async (req, res) => {
  const result = await pool.query(`
    SELECT
      (SELECT count(*)::int FROM users WHERE role = 'student')                 AS students,
      (SELECT count(*)::int FROM users WHERE suspended_at IS NOT NULL)          AS suspended_users,
      (SELECT count(*)::int FROM rides
         WHERE status IN ('active', 'full') AND departure_time > now())        AS upcoming_rides,
      (SELECT count(*)::int FROM rides WHERE status = 'in_progress')           AS rides_in_progress,
      (SELECT count(*)::int FROM bookings WHERE status = 'pending')            AS pending_bookings,
      (SELECT count(*)::int FROM flags WHERE status = 'open')                  AS open_flags,
      (SELECT count(*)::int FROM users WHERE role = 'admin')                   AS admins,
      (SELECT count(*)::int FROM rides WHERE status = 'done')                  AS rides_done,
      (SELECT count(*)::int FROM users
         WHERE role = 'student' AND created_at > now() - interval '7 days')    AS new_students_week
  `);

  res.json({ stats: result.rows[0], timeoutWorker: getTimeoutWorkerStatus() });
});

// GET /api/admin/flags?status=open|resolved|dismissed|all  (varsayılan: open)
router.get("/flags", async (req, res) => {
  const status = req.query.status || "open";
  if (!["open", "resolved", "dismissed", "all"].includes(status)) {
    return res.status(400).json({ error: "status: open, resolved, dismissed ya da all olmalı." });
  }

  const result = await pool.query(
    `SELECT f.id, f.reason, f.description, f.status, f.admin_note, f.created_at, f.resolved_at,
            rep.full_name AS reporter_name, rep.email AS reporter_email,
            tu.id AS reported_user_id, tu.full_name AS reported_user_name,
            tu.email AS reported_user_email, tu.suspended_at AS reported_user_suspended_at,
            r.id AS ride_id, r.origin_name, r.destination_name, r.departure_time,
            -- Aynı kişi/yolculuk hakkında kaç açık bildirim var? (Mockup: "2 reports")
            (SELECT count(*)::int FROM flags f2
               WHERE f2.status = 'open'
                 AND ((f.reported_user_id IS NOT NULL AND f2.reported_user_id = f.reported_user_id)
                   OR (f.ride_id IS NOT NULL AND f2.ride_id = f.ride_id))) AS open_report_count
     FROM flags f
     JOIN users rep     ON rep.id = f.reporter_id
     LEFT JOIN users tu ON tu.id = f.reported_user_id
     LEFT JOIN rides r  ON r.id = f.ride_id
     WHERE ($1 = 'all' OR f.status = $1)
     ORDER BY f.created_at DESC
     LIMIT 100`,
    [status],
  );

  res.json({ flags: result.rows });
});

// Bildirimi kapatma ortak mantığı. newStatus: "resolved" | "dismissed"
async function closeFlag(req, res, newStatus) {
  const { id } = req.params;
  const { note } = req.body;

  if (!UUID_REGEX.test(id)) {
    return res.status(404).json({ error: "Bildirim bulunamadı.", code: "FLAG_NOT_FOUND" });
  }
  if (note !== undefined && (typeof note !== "string" || note.length > 300)) {
    return res.status(400).json({ error: "Not en fazla 300 karakter olabilir." });
  }

  // WHERE status = 'open' → sadece açık bildirim kapatılabilir; ikinci kez kapatma 0 satır günceller.
  const result = await pool.query(
    `UPDATE flags
     SET status = $2, admin_note = $3, resolved_by = $4, resolved_at = now()
     WHERE id = $1 AND status = 'open'
     RETURNING *`,
    [id, newStatus, note?.trim() || null, req.user.id],
  );

  if (result.rowCount === 0) {
    const exists = await pool.query("SELECT 1 FROM flags WHERE id = $1", [id]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ error: "Bildirim bulunamadı.", code: "FLAG_NOT_FOUND" });
    }
    return res.status(409).json({ error: "Bu bildirim zaten kapatılmış.", code: "FLAG_ALREADY_CLOSED" });
  }

  await logAction(pool, {
    userId: req.user.id,
    action: `flag.${newStatus}`,
    details: { flagId: id, note: note?.trim() || null },
    req,
  });

  const message = newStatus === "resolved" ? "Bildirim çözüldü olarak kapatıldı." : "Bildirim reddedildi.";
  res.json({ message, flag: result.rows[0] });
}

// POST /api/admin/flags/:id/resolve → incelendi, gereği yapıldı
router.post("/flags/:id/resolve", (req, res) => closeFlag(req, res, "resolved"));

// POST /api/admin/flags/:id/dismiss → asılsız bulundu
router.post("/flags/:id/dismiss", (req, res) => closeFlag(req, res, "dismissed"));

// GET /api/admin/users?search=aral&filter=suspended → kullanıcı ara (ad ya da e-posta)
// filter: all | students | admins | suspended | flagged (açık bildirimi olan) | new (son 7 günde katılan öğrenci)
const USER_FILTERS = ["all", "students", "admins", "suspended", "flagged", "new"];

router.get("/users", async (req, res) => {
  const search = (req.query.search || "").trim();
  const filter = USER_FILTERS.includes(req.query.filter) ? req.query.filter : "all";

  const result = await pool.query(
    `SELECT id, full_name, student_id, email, role, avg_rating, created_at,
            suspended_at, suspension_reason,
            (SELECT count(*)::int FROM flags f WHERE f.reported_user_id = u.id AND f.status = 'open') AS open_flags
     FROM users u
     WHERE ($1 = '' OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
       AND (
         $2 = 'all'
         OR ($2 = 'students' AND role = 'student')
         OR ($2 = 'admins' AND role = 'admin')
         OR ($2 = 'suspended' AND suspended_at IS NOT NULL)
         OR ($2 = 'flagged' AND EXISTS (
               SELECT 1 FROM flags f WHERE f.reported_user_id = u.id AND f.status = 'open'))
         OR ($2 = 'new' AND role = 'student' AND created_at > now() - interval '7 days')
       )
     ORDER BY created_at DESC
     LIMIT 50`,
    [search, filter],
  );

  res.json({ users: result.rows });
});

// Askıya alınacak/açılacak kullanıcıyı getirir ve ortak kontrolleri yapar.
// Sorun varsa cevabı kendisi gönderip null döndürür.
async function findManageableUser(req, res) {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    res.status(404).json({ error: "Kullanıcı bulunamadı.", code: "USER_NOT_FOUND" });
    return null;
  }
  if (id === req.user.id) {
    res.status(400).json({ error: "Kendi hesabın üzerinde bu işlemi yapamazsın.", code: "CANNOT_TARGET_SELF" });
    return null;
  }

  const result = await pool.query("SELECT id, role, suspended_at FROM users WHERE id = $1", [id]);
  const user = result.rows[0];
  if (!user) {
    res.status(404).json({ error: "Kullanıcı bulunamadı.", code: "USER_NOT_FOUND" });
    return null;
  }
  if (user.role === "admin") {
    res.status(403).json({ error: "Başka bir yöneticinin hesabı askıya alınamaz.", code: "CANNOT_MANAGE_ADMIN" });
    return null;
  }
  return user;
}

// POST /api/admin/users/:id/suspend  body: { reason }
router.post("/users/:id/suspend", async (req, res) => {
  const { reason } = req.body;
  if (typeof reason !== "string" || reason.trim() === "" || reason.length > 200) {
    return res.status(400).json({ error: "Askıya alma sebebi zorunludur (en fazla 200 karakter)." });
  }

  const user = await findManageableUser(req, res);
  if (!user) return;

  if (user.suspended_at) {
    return res.status(409).json({ error: "Bu kullanıcı zaten askıda.", code: "USER_ALREADY_SUSPENDED" });
  }

  const result = await pool.query(
    `UPDATE users SET suspended_at = now(), suspension_reason = $2
     WHERE id = $1
     RETURNING id, full_name, email, suspended_at, suspension_reason`,
    [user.id, reason.trim()],
  );

  await logAction(pool, {
    userId: req.user.id,
    action: "user.suspended",
    details: { targetUserId: user.id, reason: reason.trim() },
    req,
  });

  res.json({ message: "Kullanıcı askıya alındı.", user: result.rows[0] });
});

// POST /api/admin/users/:id/unsuspend
router.post("/users/:id/unsuspend", async (req, res) => {
  const user = await findManageableUser(req, res);
  if (!user) return;

  if (!user.suspended_at) {
    return res.status(409).json({ error: "Bu kullanıcı askıda değil.", code: "USER_NOT_SUSPENDED" });
  }

  const result = await pool.query(
    `UPDATE users SET suspended_at = NULL, suspension_reason = NULL
     WHERE id = $1
     RETURNING id, full_name, email, suspended_at`,
    [user.id],
  );

  await logAction(pool, {
    userId: req.user.id,
    action: "user.unsuspended",
    details: { targetUserId: user.id },
    req,
  });

  res.json({ message: "Kullanıcının askısı kaldırıldı.", user: result.rows[0] });
});

// GET /api/admin/rides?status=upcoming|in_progress|done|cancelled → yolculuk listesi
// (Özet'teki "Yaklaşan ilan", "Yolda", "Tamamlanan" kutularının ayrıntısı)
const RIDE_FILTERS = {
  upcoming: { where: "r.status IN ('active', 'full') AND r.departure_time > now()", order: "r.departure_time ASC" },
  in_progress: { where: "r.status = 'in_progress'", order: "r.departure_time ASC" },
  done: { where: "r.status = 'done'", order: "r.finished_at DESC NULLS LAST" },
  cancelled: { where: "r.status = 'cancelled'", order: "r.departure_time DESC" },
};

router.get("/rides", async (req, res) => {
  const filter = RIDE_FILTERS[req.query.status] || RIDE_FILTERS.upcoming;
  // where/order sabit listeden geliyor (kullanıcı girdisi SQL'e girmez).
  const result = await pool.query(
    `SELECT r.id, r.origin_name, r.destination_name, r.departure_time, r.finished_at, r.status,
            r.total_seats, r.available_seats,
            d.id AS driver_id, d.full_name AS driver_name,
            (SELECT count(*)::int FROM bookings b WHERE b.ride_id = r.id AND b.status = 'pending') AS pending_count,
            (SELECT coalesce(sum(b.seats_requested), 0)::int FROM bookings b
              WHERE b.ride_id = r.id AND b.status = 'confirmed') AS confirmed_seats
     FROM rides r
     JOIN users d ON d.id = r.driver_id
     WHERE ${filter.where}
     ORDER BY ${filter.order}
     LIMIT 100`,
  );
  res.json({ rides: result.rows });
});

// GET /api/admin/bookings → sürücünün yanıtını bekleyen koltuk istekleri (en yakın süre dolumu önce)
router.get("/bookings", async (req, res) => {
  const result = await pool.query(
    `SELECT b.id, b.status, b.seats_requested, b.pickup_point, b.requested_at, b.expires_at,
            p.id AS passenger_id, p.full_name AS passenger_name,
            r.id AS ride_id, r.origin_name, r.destination_name, r.departure_time,
            d.id AS driver_id, d.full_name AS driver_name
     FROM bookings b
     JOIN rides r ON r.id = b.ride_id
     JOIN users p ON p.id = b.passenger_id
     JOIN users d ON d.id = r.driver_id
     WHERE b.status = 'pending'
     ORDER BY b.expires_at ASC
     LIMIT 100`,
  );
  res.json({ bookings: result.rows });
});

// GET /api/admin/audit-logs?action=booking&limit=50 → son olaylar (Mockup S12 "Audit log")
// action verilirse o önekle başlayanlar: "booking" → booking.requested, booking.confirmed...
router.get("/audit-logs", async (req, res) => {
  const action = (req.query.action || "").trim();
  const limit = Math.min(Number.parseInt(req.query.limit, 10) || 50, 200);

  const result = await pool.query(
    `SELECT a.id, a.action_type, a.details, a.ip_address, a.created_at,
            u.full_name AS user_name, u.email AS user_email
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.user_id
     WHERE $1 = '' OR a.action_type LIKE $1 || '%'
     ORDER BY a.created_at DESC
     LIMIT $2`,
    [action, limit],
  );

  res.json({ logs: result.rows });
});

export default router;