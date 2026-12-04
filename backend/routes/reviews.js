import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { REVIEW_COMMENT_MAX_LENGTH, REVIEW_TAGS, UUID_REGEX } from "../utils/constants.js";

const router = Router();

router.use(requireAuth);

// POST /api/reviews → tamamlanmış bir yolculuktan sonra puan ve yorum (UC-07)
// body: { rideId, targetId, rating, tags?, comment? }
router.post("/", async (req, res) => {
  const { rideId, targetId, rating, tags = [], comment } = req.body;
  const authorId = req.user.id;

  // 1) Gövde kontrolleri
  if (!UUID_REGEX.test(rideId || "") || !UUID_REGEX.test(targetId || "")) {
    return res.status(400).json({ error: "Yolculuk ve puanlanan kişi zorunludur." });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "Puan 1 ile 5 arasında bir tam sayı olmalıdır." });
  }
  if (!Array.isArray(tags) || tags.some((tag) => !REVIEW_TAGS.includes(tag))) {
    return res.status(400).json({ error: `Geçerli etiketler: ${REVIEW_TAGS.join(", ")}` });
  }
  if (comment !== undefined && (typeof comment !== "string" || comment.length > REVIEW_COMMENT_MAX_LENGTH)) {
    return res.status(400).json({ error: `Yorum en fazla ${REVIEW_COMMENT_MAX_LENGTH} karakter olabilir.` });
  }
  if (targetId === authorId) {
    return res.status(400).json({ error: "Kendini puanlayamazsın.", code: "CANNOT_TARGET_SELF" });
  }

  // 2) Yolculuk tamamlanmış mı, kim sürücü?
  const rideResult = await pool.query("SELECT id, driver_id, status FROM rides WHERE id = $1", [rideId]);
  const ride = rideResult.rows[0];
  if (!ride) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }
  if (ride.status !== "done") {
    return res.status(409).json({ error: "Sadece tamamlanmış yolculuklar puanlanabilir.", code: "RIDE_NOT_COMPLETED" });
  }

  // 3) Bu yolculuğun onaylı yolcuları
  const passengersResult = await pool.query(
    "SELECT passenger_id FROM bookings WHERE ride_id = $1 AND status = 'confirmed'",
    [rideId],
  );
  const passengerIds = passengersResult.rows.map((row) => row.passenger_id);

  // 4) Kim kimi puanlayabilir? Sürücü → onaylı yolcuyu, onaylı yolcu → sürücüyü.
  const authorIsDriver = authorId === ride.driver_id;
  const authorIsPassenger = passengerIds.includes(authorId);
  const allowed =
    (authorIsDriver && passengerIds.includes(targetId)) ||
    (authorIsPassenger && targetId === ride.driver_id);

  if (!authorIsDriver && !authorIsPassenger) {
    return res.status(403).json({ error: "Sadece bu yolculuğa katılanlar puan verebilir.", code: "NOT_PARTICIPANT" });
  }
  if (!allowed) {
    return res.status(400).json({ error: "Bu kişiyi bu yolculuk için puanlayamazsın.", code: "INVALID_REVIEW_TARGET" });
  }

  // 5) Yorumu kaydet ve hedefin ortalama puanını güncelle (tek transaction).
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const reviewResult = await client.query(
      `INSERT INTO reviews (ride_id, author_id, target_id, rating_score, tags, comment)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [rideId, authorId, targetId, rating, [...new Set(tags)], comment?.trim() || null],
    );

    await client.query(
      `UPDATE users
       SET avg_rating = (SELECT ROUND(AVG(rating_score), 2) FROM reviews WHERE target_id = $1)
       WHERE id = $1`,
      [targetId],
    );

    await client.query("COMMIT");
    res.status(201).json({ message: "Değerlendirmen kaydedildi.", review: reviewResult.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505") {
      return res.status(409).json({ error: "Bu kişiyi bu yolculuk için zaten puanladın.", code: "REVIEW_ALREADY_EXISTS" });
    }
    throw err;
  } finally {
    client.release();
  }
});

// GET /api/reviews/pending → puanlamayı bekleyenler ("Sürücüyü puanla" / "Yolcuları puanla")
router.get("/pending", async (req, res) => {
  const result = await pool.query(
    `-- Sürücü olduğum tamamlanmış yolculuklarda henüz puanlamadığım onaylı yolcular
     SELECT r.id AS ride_id, r.origin_name, r.destination_name, r.finished_at,
            u.id AS target_id, u.full_name AS target_name, 'passenger' AS target_role
     FROM rides r
     JOIN bookings b ON b.ride_id = r.id AND b.status = 'confirmed'
     JOIN users u ON u.id = b.passenger_id
     WHERE r.driver_id = $1
       AND r.status = 'done'
       AND NOT EXISTS (
         SELECT 1 FROM reviews v
         WHERE v.ride_id = r.id AND v.author_id = $1 AND v.target_id = b.passenger_id
       )

     UNION ALL

     -- Yolcu olduğum tamamlanmış yolculuklarda henüz puanlamadığım sürücü
     SELECT r.id, r.origin_name, r.destination_name, r.finished_at,
            u.id, u.full_name, 'driver'
     FROM rides r
     JOIN bookings b ON b.ride_id = r.id AND b.status = 'confirmed' AND b.passenger_id = $1
     JOIN users u ON u.id = r.driver_id
     WHERE r.status = 'done'
       AND NOT EXISTS (
         SELECT 1 FROM reviews v
         WHERE v.ride_id = r.id AND v.author_id = $1 AND v.target_id = r.driver_id
       )

     ORDER BY finished_at DESC`,
    [req.user.id],
  );

  res.json({ pending: result.rows });
});

export default router;