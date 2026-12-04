import { Router } from "express";
import { pool } from "../db.js";
import { logAction } from "../utils/audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { FLAG_REASONS, UUID_REGEX } from "../utils/constants.js";

const router = Router();

router.use(requireAuth);

// POST /api/flags → güvenlik sorunu bildir (Mockup S11 "Report a safety issue")
// body: { rideId?, reportedUserId?, reason, description? }  — rideId ve reportedUserId'den en az biri
router.post("/", async (req, res) => {
  const { rideId, reportedUserId, reason, description } = req.body;
  const reporterId = req.user.id;

  if (!rideId && !reportedUserId) {
    return res.status(400).json({ error: "Bir yolculuk ya da kullanıcı seçmelisin." });
  }
  if ((rideId && !UUID_REGEX.test(rideId)) || (reportedUserId && !UUID_REGEX.test(reportedUserId))) {
    return res.status(404).json({ error: "Bildirilen yolculuk ya da kullanıcı bulunamadı." });
  }
  if (!FLAG_REASONS.includes(reason)) {
    return res.status(400).json({ error: `Geçerli sebepler: ${FLAG_REASONS.join(", ")}` });
  }
  if (description !== undefined && (typeof description !== "string" || description.length > 500)) {
    return res.status(400).json({ error: "Açıklama en fazla 500 karakter olabilir." });
  }
  if (reportedUserId === reporterId) {
    return res.status(400).json({ error: "Kendini bildiremezsin.", code: "CANNOT_TARGET_SELF" });
  }

  if (reportedUserId) {
    const userResult = await pool.query("SELECT 1 FROM users WHERE id = $1", [reportedUserId]);
    if (userResult.rowCount === 0) {
      return res.status(404).json({ error: "Bildirilen kullanıcı bulunamadı." });
    }
  }

  if (rideId) {
    // Sadece o yolculuğun sürücüsü ya da o yolculuğa istek göndermiş biri bildirebilir.
    const rideResult = await pool.query(
      `SELECT r.driver_id,
              EXISTS (SELECT 1 FROM bookings b WHERE b.ride_id = r.id AND b.passenger_id = $2) AS has_booking
       FROM rides r
       WHERE r.id = $1`,
      [rideId, reporterId],
    );
    const ride = rideResult.rows[0];
    if (!ride) {
      return res.status(404).json({ error: "Bildirilen yolculuk bulunamadı." });
    }
    if (ride.driver_id !== reporterId && !ride.has_booking) {
      return res.status(403).json({ error: "Sadece katıldığın yolculukları bildirebilirsin.", code: "NOT_PARTICIPANT" });
    }
  }

  // Aynı kişi aynı konuda açık bir bildirimi varken tekrar bildiremesin (spam).
  const duplicate = await pool.query(
    `SELECT 1 FROM flags
     WHERE reporter_id = $1 AND status = 'open'
       AND ride_id IS NOT DISTINCT FROM $2
       AND reported_user_id IS NOT DISTINCT FROM $3`,
    [reporterId, rideId || null, reportedUserId || null],
  );
  if (duplicate.rowCount > 0) {
    return res.status(409).json({ error: "Bu konuda zaten açık bir bildirimin var.", code: "FLAG_ALREADY_OPEN" });
  }

  const result = await pool.query(
    `INSERT INTO flags (reporter_id, ride_id, reported_user_id, reason, description)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, ride_id, reported_user_id, reason, description, status, created_at`,
    [reporterId, rideId || null, reportedUserId || null, reason, description?.trim() || null],
  );

    await logAction(pool, {
    userId: reporterId,
    action: "flag.created",
    details: { flagId: result.rows[0].id, rideId: rideId || null, reportedUserId: reportedUserId || null, reason },
    req,
  });

  res.status(201).json({ message: "Bildirimin yöneticilere iletildi.", flag: result.rows[0] });
});

export default router;