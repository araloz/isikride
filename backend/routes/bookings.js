import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireVerified } from "../middleware/requireVerified.js";
import { BOOKING_TIMEOUT_MS, UUID_REGEX } from "../utils/constants.js";
import { releaseSeats } from "../utils/seats.js";
import { logAction } from "../utils/audit.js";

const router = Router();

router.use(requireAuth);

// POST /api/bookings → koltuk iste (UC-04) — sadece e-postası doğrulanmış öğrenciler
// body: { rideId, seats?, pickupPoint?, notes? }
router.post("/", requireVerified, async (req, res) => {
  // costAcknowledged: ücretli ilanda yolcu "elden ödeme" uyarısını okuyup "Anladım"ı işaretledi mi
  const { rideId, seats = 1, pickupPoint, notes, costAcknowledged } = req.body;

  if (typeof rideId !== "string" || !UUID_REGEX.test(rideId)) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }
  if (!Number.isInteger(seats) || seats < 1 || seats > 7) {
    return res.status(400).json({ error: "Koltuk sayısı 1 ile 7 arasında olmalıdır." });
  }
  if (pickupPoint !== undefined && (typeof pickupPoint !== "string" || pickupPoint.length > 100)) {
    return res.status(400).json({ error: "Buluşma noktası en fazla 100 karakter olabilir." });
  }
  if (notes !== undefined && (typeof notes !== "string" || notes.length > 300)) {
    return res.status(400).json({ error: "Not en fazla 300 karakter olabilir." });
  }

  const client = await pool.connect();

  // İşlemi geri alıp hata cevabı veren küçük yardımcı.
  async function rollbackWith(status, message, code) {
    await client.query("ROLLBACK");
    return res.status(status).json({ error: message, code });
  }

  try {
    await client.query("BEGIN");

    // FOR UPDATE: bu yolculuk satırını işlem bitene kadar KİLİTLE.
    // Aynı anda gelen diğer koltuk istekleri burada sırasını bekler.
    const rideResult = await client.query(
      `SELECT id, driver_id, available_seats, status, departure_time, cost_type
       FROM rides
       WHERE id = $1
       FOR UPDATE`,
      [rideId],
    );
    const ride = rideResult.rows[0];

    if (!ride) {
      return rollbackWith(404, "Yolculuk bulunamadı.", "RIDE_NOT_FOUND");
    }
    if (ride.driver_id === req.user.id) {
      return rollbackWith(400, "Kendi ilanına koltuk isteyemezsin.", "OWN_RIDE");
    }
    if (ride.status !== "active" && ride.status !== "full") {
      return rollbackWith(409, "Bu yolculuk artık rezervasyona açık değil.", "RIDE_NOT_BOOKABLE");
    }
    if (new Date(ride.departure_time) <= new Date()) {
      return rollbackWith(409, "Bu yolculuk zaten kalktı.", "RIDE_ALREADY_DEPARTED");
    }
    if (ride.available_seats < seats) {
      return rollbackWith(409, "Yeterli boş koltuk kalmadı.", "SEATS_UNAVAILABLE");
    }
    // Ücretli yolculukta ödeme uygulamada değil, elden yapılır: yolcu bunu onaylamadan istek gönderemez.
    if (ride.cost_type === "paid" && costAcknowledged !== true) {
      return rollbackWith(
        400,
        "Bu yolculuk ücretli. Ödemenin elden yapılacağını onaylaman gerekiyor.",
        "COST_NOT_ACKNOWLEDGED",
      );
    }

    // Son yanıt zamanı: şimdi + 30 dk, ama kalkıştan sonra olamaz.
    const expiresAt = new Date(
      Math.min(Date.now() + BOOKING_TIMEOUT_MS, new Date(ride.departure_time).getTime()),
    );

    const bookingResult = await client.query(
      `INSERT INTO bookings (ride_id, passenger_id, seats_requested, pickup_point, passenger_notes, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [rideId, req.user.id, seats, pickupPoint?.trim() || null, notes?.trim() || null, expiresAt],
    );

    // Koltuğu ayır. Hiç koltuk kalmadıysa yolculuk "full" olur.
    await client.query(
      `UPDATE rides
       SET available_seats = available_seats - $2,
           status = CASE WHEN available_seats - $2 = 0 THEN 'full' ELSE status END
       WHERE id = $1`,
      [rideId, seats],
    );

    await logAction(client, {
      userId: req.user.id,
      action: "booking.requested",
      details: { bookingId: bookingResult.rows[0].id, rideId, seats },
      req,
    });

    await client.query("COMMIT");
    res.status(201).json({ message: "Koltuk isteğin sürücüye iletildi.", booking: bookingResult.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23505") {
      return res.status(409).json({ error: "Bu yolculuk için zaten bekleyen veya onaylı bir isteğin var.", code: "BOOKING_ALREADY_EXISTS" });
    }
    throw err;
  } finally {
    client.release();
  }
});

// GET /api/bookings/mine → yolcu olarak isteklerim (S07)
router.get("/mine", async (req, res) => {
  const result = await pool.query(
    `SELECT b.id, b.status, b.seats_requested, b.pickup_point, b.requested_at, b.expires_at, b.responded_at,
            r.id AS ride_id, r.origin_name, r.destination_name, r.departure_time, r.cost_type,
            u.full_name AS driver_name, u.avg_rating AS driver_rating
     FROM bookings b
     JOIN rides r ON r.id = b.ride_id
     JOIN users u ON u.id = r.driver_id
     WHERE b.passenger_id = $1
     ORDER BY b.requested_at DESC`,
    [req.user.id],
  );

  res.json({ bookings: result.rows });
});

// Bir isteği, yolculuğun sürücüsüyle birlikte getirir ve KİLİTLER.
// (Worker ya da diğer kişi aynı anda aynı isteği değiştirmesin.)
async function lockBooking(client, bookingId) {
  const result = await client.query(
    `SELECT b.id, b.ride_id, b.passenger_id, b.seats_requested, b.status, b.expires_at,
            r.driver_id, r.departure_time
     FROM bookings b
     JOIN rides r ON r.id = b.ride_id
     WHERE b.id = $1
     FOR UPDATE OF b`,
    [bookingId],
  );
  return result.rows[0];
}

// Sürücünün onay/red ortak mantığı (UC-05).
// newStatus: "confirmed" ya da "rejected"
async function driverRespond(req, res, newStatus) {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(404).json({ error: "İstek bulunamadı.", code: "BOOKING_NOT_FOUND" });
  }

  const client = await pool.connect();

  async function rollbackWith(status, message, code) {
    await client.query("ROLLBACK");
    return res.status(status).json({ error: message, code });
  }

  try {
    await client.query("BEGIN");
    const booking = await lockBooking(client, id);

    if (!booking) {
      return rollbackWith(404, "İstek bulunamadı.", "BOOKING_NOT_FOUND");
    }
    // Yetki: sadece ilanın sahibi yanıtlayabilir.
    if (booking.driver_id !== req.user.id) {
      return rollbackWith(403, "Bu isteği sadece ilan sahibi yanıtlayabilir.", "NOT_RIDE_OWNER");
    }
    if (booking.status !== "pending") {
      return rollbackWith(409, "Bu istek artık beklemede değil.", "BOOKING_NOT_PENDING");
    }
    if (new Date(booking.expires_at) <= new Date()) {
      return rollbackWith(409, "Yanıt süresi doldu; istek otomatik iptal ediliyor.", "BOOKING_EXPIRED");
    }

    const updated = await client.query(
      `UPDATE bookings SET status = $2, responded_at = now()
       WHERE id = $1
       RETURNING *`,
      [id, newStatus],
    );

    // Reddedilirse ayrılan koltuk geri verilir.
    if (newStatus === "rejected") {
      await releaseSeats(client, booking.ride_id, booking.seats_requested);
    }

    await logAction(client, {
      userId: req.user.id,
      action: `booking.${newStatus}`,
      details: { bookingId: id, rideId: booking.ride_id },
      req,
    });

    await client.query("COMMIT");
    const message = newStatus === "confirmed" ? "İstek onaylandı." : "İstek reddedildi.";
    res.json({ message, booking: updated.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// POST /api/bookings/:id/approve → sürücü onaylar
router.post("/:id/approve", (req, res) => driverRespond(req, res, "confirmed"));

// POST /api/bookings/:id/reject → sürücü reddeder
router.post("/:id/reject", (req, res) => driverRespond(req, res, "rejected"));

// POST /api/bookings/:id/cancel → yolcu vazgeçer
router.post("/:id/cancel", async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(404).json({ error: "İstek bulunamadı.", code: "BOOKING_NOT_FOUND" });
  }

  const client = await pool.connect();

  async function rollbackWith(status, message, code) {
    await client.query("ROLLBACK");
    return res.status(status).json({ error: message, code });
  }

  try {
    await client.query("BEGIN");
    const booking = await lockBooking(client, id);

    if (!booking) {
      return rollbackWith(404, "İstek bulunamadı.", "BOOKING_NOT_FOUND");
    }
    // Yetki: sadece isteği gönderen yolcu iptal edebilir.
    if (booking.passenger_id !== req.user.id) {
      return rollbackWith(403, "Bu isteği sadece gönderen kişi iptal edebilir.", "NOT_BOOKING_OWNER");
    }
    if (booking.status !== "pending" && booking.status !== "confirmed") {
      return rollbackWith(409, "Bu istek zaten sonuçlanmış.", "BOOKING_ALREADY_CLOSED");
    }
    if (new Date(booking.departure_time) <= new Date()) {
      return rollbackWith(409, "Yolculuk kalktıktan sonra iptal edilemez.", "RIDE_ALREADY_DEPARTED");
    }

    const updated = await client.query(
      `UPDATE bookings SET status = 'cancelled_by_user', responded_at = now()
       WHERE id = $1
       RETURNING *`,
      [id],
    );
    await releaseSeats(client, booking.ride_id, booking.seats_requested);

    await logAction(client, {
      userId: req.user.id,
      action: "booking.cancelled_by_user",
      details: { bookingId: id, rideId: booking.ride_id },
      req,
    });

    await client.query("COMMIT");
    res.json({ message: "İsteğin iptal edildi.", booking: updated.rows[0] });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

export default router;