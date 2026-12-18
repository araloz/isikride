import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { UUID_REGEX } from "../utils/constants.js";

const router = Router();

router.use(requireAuth);

// GET /api/users/:id → başka bir öğrencinin herkese açık profili (S10, S05'teki sürücü kartı)
// KVKK: e-posta, öğrenci no, telefon gibi kişisel bilgiler burada GÖSTERİLMEZ.
router.get("/:id", async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(404).json({ error: "Kullanıcı bulunamadı.", code: "USER_NOT_FOUND" });
  }

  const userResult = await pool.query(
        `SELECT u.id, u.full_name, u.avg_rating, u.created_at,
            u.email_verified, u.bio, u.preferences, u.driver_preferences, u.car_model, u.car_color,
            (u.email ILIKE '%@isikun.edu.tr') AS is_staff,  -- e-postanın kendisi gösterilmez (KVKK)
            (SELECT count(*)::int FROM reviews v WHERE v.target_id = u.id) AS review_count,
            (SELECT count(*)::int FROM rides r WHERE r.driver_id = u.id AND r.status = 'done') AS rides_as_driver,
            (SELECT count(*)::int
               FROM bookings b JOIN rides r ON r.id = b.ride_id
               WHERE b.passenger_id = u.id AND b.status = 'confirmed' AND r.status = 'done') AS rides_as_passenger
     FROM users u
     WHERE u.id = $1`,
    [id],
  );
  const user = userResult.rows[0];
  if (!user) {
    return res.status(404).json({ error: "Kullanıcı bulunamadı.", code: "USER_NOT_FOUND" });
  }

  const reviewsResult = await pool.query(
    `SELECT v.id, v.rating_score, v.tags, v.comment, v.created_at, v.is_penalty, a.full_name AS author_name
     FROM reviews v
     LEFT JOIN users a ON a.id = v.author_id  -- sistem cezasının yazarı yok (author_id NULL)
     WHERE v.target_id = $1
     ORDER BY v.created_at DESC
     LIMIT 10`,
    [id],
  );

  res.json({ user: { ...user, recent_reviews: reviewsResult.rows } });
});

export default router;