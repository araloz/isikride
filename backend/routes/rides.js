import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validateRide } from "../utils/rideValidation.js";

const router = Router();

router.use(requireAuth); // Tüm rotalar için kimlik doğrulama gerektir

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


  // POST /api/rides → yeni yolculuk ilanı (UC-02)
router.post("/", async (req, res) => {
  const errorMessage = validateRide(req.body);
  if (errorMessage) {
    return res.status(400).json({ error: errorMessage });
  }

  const {
    originName, originLat, originLng,
    destinationName, destinationLat, destinationLng,
    departureTime, totalSeats, notes, stops = [],
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const rideResult = await client.query(
      `INSERT INTO rides (driver_id, origin_name, origin_lat, origin_lng,
                          destination_name, dest_lat, dest_lng,
                          departure_time, total_seats, available_seats, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10)
       RETURNING *`,
      [
        req.user.id, originName.trim(), originLat, originLng,
        destinationName.trim(), destinationLat, destinationLng,
        departureTime, totalSeats, notes || null,
      ],
    );
    const ride = rideResult.rows[0];

    for (let i = 0; i < stops.length; i++) {
      await client.query(
        `INSERT INTO route_waypoints (ride_id, stop_order, stop_name, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5)`,
        [ride.id, i + 1, stops[i].name.trim(), stops[i].lat, stops[i].lng],
      );
    }

    await client.query("COMMIT");
    res.status(201).json({ message: "Yolculuk yayınlandı.", ride });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

// GET /api/rides → yaklaşan aktif yolculuklar (UC-03)
router.get("/", async (req, res) => {
  const result = await pool.query(
    `SELECT r.id, r.origin_name, r.origin_lat, r.origin_lng,
            r.destination_name, r.dest_lat, r.dest_lng,
            r.departure_time, r.total_seats, r.available_seats, r.status,
            u.id AS driver_id, u.full_name AS driver_name, u.avg_rating AS driver_rating
     FROM rides r
     JOIN users u ON u.id = r.driver_id
     WHERE r.status IN ('active', 'full')
       AND r.departure_time > now()
     ORDER BY r.departure_time
     LIMIT 50`,
  );

  res.json({ rides: result.rows });
});

// GET /api/rides/:id → tek yolculuğun detayı + ara durakları (S05)
router.get("/:id", async (req, res) => {
  const { id } = req.params;

  if (!UUID_REGEX.test(id)) {
    return res.status(404).json({ error: "Yolculuk bulunamadı." });
  }

  const rideResult = await pool.query(
    `SELECT r.*, u.full_name AS driver_name, u.avg_rating AS driver_rating
     FROM rides r
     JOIN users u ON u.id = r.driver_id
     WHERE r.id = $1`,
    [id],
  );
  const ride = rideResult.rows[0];

  if (!ride) {
    return res.status(404).json({ error: "Yolculuk bulunamadı." });
  }

  const stopsResult = await pool.query(
    `SELECT stop_order, stop_name, latitude, longitude
     FROM route_waypoints
     WHERE ride_id = $1
     ORDER BY stop_order`,
    [id],
  );

  res.json({ ride: { ...ride, stops: stopsResult.rows } });
});

export default router;