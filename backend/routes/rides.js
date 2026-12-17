import { Router } from "express";
import { pool } from "../db.js";
import { logAction } from "../utils/audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireVerified } from "../middleware/requireVerified.js";
import { validateRide } from "../utils/rideValidation.js";
import { parseSearchQuery } from "../utils/searchValidation.js";
import { RIDE_TRANSITIONS, RIDE_STATUS_LABELS } from "../utils/rideTransitions.js";
import { RIDE_OPTIONS, RIDE_START_WINDOW_MINUTES } from "../utils/constants.js";
import { broadcastRideEvent } from "../realtime/socket.js";
import { getRoute } from "../services/routing.js";
import { savePlannedRoute } from "../services/plannedRoute.js";

const router = Router();

// Canlı takip sütunları: ilan detayında sadece katılımcılar ve admin görür.
const PRIVATE_TRACKING_FIELDS = [
  "last_lat", "last_lng", "last_location_at", "remaining_distance_m",
  "eta_at", "eta_updated_at", "off_route", "stopped_since",
];

router.use(requireAuth); // Tüm rotalar için kimlik doğrulama gerektir

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


  // POST /api/rides → yeni yolculuk ilanı (UC-02) — sadece e-postası doğrulanmış öğrenciler
router.post("/", requireVerified, async (req, res) => {
  const errorMessage = validateRide(req.body);
  if (errorMessage) {
    return res.status(400).json({ error: errorMessage });
  }

  const {
    originName, originLat, originLng,
    destinationName, destinationLat, destinationLng,
    departureTime, totalSeats, notes, stops = [], options = [], costType,
  } = req.body;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const rideResult = await client.query(
      `INSERT INTO rides (driver_id, origin_name, origin_lat, origin_lng,
                          destination_name, dest_lat, dest_lng,
                          departure_time, total_seats, available_seats, notes, options, cost_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10, $11, $12)
       RETURNING *`,
      [
        req.user.id, originName.trim(), originLat, originLng,
        destinationName.trim(), destinationLat, destinationLng,
        departureTime, totalSeats, notes || null,
        // Aynı seçenek iki kez gelirse bir kez kaydedilir; sıra RIDE_OPTIONS'taki gibi olur.
        RIDE_OPTIONS.filter((o) => options.includes(o)),
        costType,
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

    await logAction(client, {
      userId: req.user.id,
      action: "ride.created",
      details: { rideId: ride.id, from: ride.origin_name, to: ride.destination_name },
      req,
    });

    await client.query("COMMIT");
    res.status(201).json({ message: "Yolculuk yayınlandı.", ride });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
});

// POST /api/rides/route-preview → ilan verirken önizleme haritası için yol rotası (kaydedilmez)
// body: { points: [{ lat, lng }, ...] }  sırayla kalkış → duraklar → varış (2–7 nokta)
const MAX_PREVIEW_POINTS = 7;
router.post("/route-preview", async (req, res) => {
  const { points } = req.body;
  const valid =
    Array.isArray(points) &&
    points.length >= 2 &&
    points.length <= MAX_PREVIEW_POINTS &&
    points.every((p) =>
      typeof p?.lat === "number" && p.lat >= -90 && p.lat <= 90 &&
      typeof p?.lng === "number" && p.lng >= -180 && p.lng <= 180);
  if (!valid) {
    return res.status(400).json({ error: `2 ile ${MAX_PREVIEW_POINTS} arasında geçerli nokta gönderilmeli.` });
  }
  const route = await getRoute(points.map((p) => ({ lat: p.lat, lng: p.lng })));
  res.json({ route });
});

// GET /api/rides → yaklaşan aktif yolculuklar (UC-03)
// GET /api/rides?fromLat=&fromLng=&toLat=&toLng=&radiusKm=&date=&timeFrom=&timeTo=&seats=&minRating=&options=&cost=&sort=&limit=&offset=
//   options=large_items,no_smoking → bu seçeneklerin HEPSİ işaretli ilanlar
//   cost=free|paid → sadece ücretsiz / sadece ücretli ilanlar
// Hiç filtre verilmezse: yaklaşan ilk 50 ilan (eskisi gibi). Bütün filtreler isteğe bağlı (Mockup S04).
router.get("/", async (req, res) => {
  const parsed = parseSearchQuery(req.query);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }
  const f = parsed.filters;

  // Dinamik sorgu: sadece verilen filtreler WHERE'e eklenir. Değerler HER ZAMAN $1, $2... ile gider.
  const params = [];
  const param = (value) => {
    params.push(value);
    return `$${params.length}`;
  };
  const conditions = ["r.status IN ('active', 'full')", "r.departure_time > now()"];
  const extraColumns = [];

  // Kalkış noktası ya da ARA DURAKLARDAN biri aranan yere yakın mı?
  if (f.from) {
    const lat = param(f.from.lat);
    const lng = param(f.from.lng);
    const distance = `LEAST(
      approx_distance_km(r.origin_lat, r.origin_lng, ${lat}, ${lng}),
      (SELECT min(approx_distance_km(w.latitude, w.longitude, ${lat}, ${lng}))
         FROM route_waypoints w WHERE w.ride_id = r.id))`;
    extraColumns.push(`round((${distance})::numeric, 1) AS from_distance_km`);
    conditions.push(`${distance} <= ${param(f.radiusKm)}`);
  }

  // Varış noktası ya da ARA DURAKLARDAN biri aranan yere yakın mı?
  if (f.to) {
    const lat = param(f.to.lat);
    const lng = param(f.to.lng);
    const distance = `LEAST(
      approx_distance_km(r.dest_lat, r.dest_lng, ${lat}, ${lng}),
      (SELECT min(approx_distance_km(w.latitude, w.longitude, ${lat}, ${lng}))
         FROM route_waypoints w WHERE w.ride_id = r.id))`;
    extraColumns.push(`round((${distance})::numeric, 1) AS to_distance_km`);
    conditions.push(`${distance} <= ${param(f.radiusKm)}`);
  }

  // Gün ve saat Türkiye saatine göre karşılaştırılır (veritabanında UTC duruyor).
  const localTime = "(r.departure_time AT TIME ZONE 'Europe/Istanbul')";
  if (f.date) conditions.push(`${localTime}::date = ${param(f.date)}`);
  if (f.timeFrom) conditions.push(`${localTime}::time >= ${param(f.timeFrom)}`);
  if (f.timeTo) conditions.push(`${localTime}::time <= ${param(f.timeTo)}`);
  if (f.seats) conditions.push(`r.available_seats >= ${param(f.seats)}`);
  if (f.minRating) conditions.push(`u.avg_rating >= ${param(f.minRating)}`);
  if (f.options) conditions.push(`r.options @> ${param(f.options)}::text[]`);
  if (f.costType) conditions.push(`r.cost_type = ${param(f.costType)}`);

  const orderBy = {
    departure: "r.departure_time",
    rating: "u.avg_rating DESC NULLS LAST, r.departure_time",
    seats: "r.available_seats DESC, r.departure_time",
  }[f.sort];

  // Bir fazlasını iste: gelirse "daha fazla sonuç var" (hasMore) demektir.
  const result = await pool.query(
    `SELECT r.id, r.origin_name, r.origin_lat, r.origin_lng,
            r.destination_name, r.dest_lat, r.dest_lng,
            r.departure_time, r.total_seats, r.available_seats, r.status, r.options, r.cost_type,
            u.id AS driver_id, u.full_name AS driver_name, u.avg_rating AS driver_rating
            ${extraColumns.map((column) => `, ${column}`).join("")}
     FROM rides r
     JOIN users u ON u.id = r.driver_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY ${orderBy}
     LIMIT ${param(f.limit + 1)} OFFSET ${param(f.offset)}`,
    params,
  );

  const hasMore = result.rows.length > f.limit;
  res.json({
    rides: result.rows.slice(0, f.limit),
    page: { limit: f.limit, offset: f.offset, hasMore },
  });
});


// GET /api/rides/mine → sürücü olarak ilanlarım + gelen istekler (S09)
// DİKKAT: "/:id" route'undan ÖNCE tanımlanmalı, yoksa "mine" bir id sanılır.
router.get("/mine", async (req, res) => {
  const ridesResult = await pool.query(
    `SELECT id, origin_name, destination_name, departure_time,
            total_seats, available_seats, status, options, cost_type
     FROM rides
     WHERE driver_id = $1
     ORDER BY departure_time DESC`,
    [req.user.id],
  );

  const bookingsResult = await pool.query(
    `SELECT b.id, b.ride_id, b.status, b.seats_requested, b.pickup_point, b.passenger_notes,
            b.requested_at, b.expires_at, b.responded_at,
            b.passenger_id, u.full_name AS passenger_name, u.avg_rating AS passenger_rating,
            u.preferences AS passenger_preferences
     FROM bookings b
     JOIN rides r ON r.id = b.ride_id
     JOIN users u ON u.id = b.passenger_id
     WHERE r.driver_id = $1
     ORDER BY b.requested_at`,
    [req.user.id],
  );

  // Her ilanın altına kendi isteklerini yerleştir.
  const rides = ridesResult.rows.map((ride) => ({
    ...ride,
    bookings: bookingsResult.rows.filter((b) => b.ride_id === ride.id),
  }));

  res.json({ rides });
});



// GET /api/rides/:id/route → ilanın planlanan yol rotası (herkese açık: kalkış/durak/varış zaten görünüyor).
// Daha önce hesaplanmadıysa şimdi hesaplanıp kaydedilir. Aracın canlı konumu burada YOK (o /api/tracking'de).
router.get("/:id/route", async (req, res) => {
  const { id } = req.params;
  if (!UUID_REGEX.test(id)) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }
  const result = await pool.query(
    `SELECT id, origin_lat, origin_lng, dest_lat, dest_lng,
            route_geometry, route_distance_m, route_duration_s, route_source
     FROM rides WHERE id = $1`,
    [id],
  );
  const ride = result.rows[0];
  if (!ride) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }

  const route = ride.route_geometry
    ? {
        geometry: ride.route_geometry,
        distanceM: ride.route_distance_m,
        durationS: ride.route_duration_s,
        source: ride.route_source,
      }
    : await savePlannedRoute(ride);
  res.json({ route });
});

// GET /api/rides/:id → tek yolculuğun detayı + ara durakları (S05)
router.get("/:id", async (req, res) => {
  const { id } = req.params;

  if (!UUID_REGEX.test(id)) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }

    const rideResult = await pool.query(
    `SELECT r.*, u.full_name AS driver_name, u.avg_rating AS driver_rating,
            u.car_model AS driver_car_model, u.car_color AS driver_car_color,
            u.car_plate AS driver_car_plate
     FROM rides r
     JOIN users u ON u.id = r.driver_id
     WHERE r.id = $1`,
    [id],
  );
  const ride = rideResult.rows[0];

  if (!ride) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }

    // Gizlilik: plaka ve canlı konum bilgileri sadece sürücüye, onaylı yolculara ve admin'e.
  const isDriver = ride.driver_id === req.user.id;
  const isAdmin = req.user.role === "admin";
  let isPassenger = false;
  if (!isDriver && !isAdmin) {
    const confirmed = await pool.query(
      "SELECT 1 FROM bookings WHERE ride_id = $1 AND passenger_id = $2 AND status = 'confirmed'",
      [id, req.user.id],
    );
    isPassenger = confirmed.rowCount > 0;
  }
  if (!isDriver && !isAdmin && !isPassenger) {
    ride.driver_car_plate = null;
    for (const field of PRIVATE_TRACKING_FIELDS) {
      delete ride[field];
    }
  }
  // Rota çizgisi büyük ilan detayında değil /api/tracking/:id'de dönüyor.
  delete ride.route_geometry;

  const stopsResult = await pool.query(
    `SELECT stop_order, stop_name, latitude, longitude
     FROM route_waypoints
     WHERE ride_id = $1
     ORDER BY stop_order`,
    [id],
  );

  // can_track: bu kullanıcı canlı takip ekranını açabilir mi (sürücü, onaylı yolcu, admin).
  res.json({ ride: { ...ride, can_track: isDriver || isAdmin || isPassenger, stops: stopsResult.rows } });
});

// Sürücünün yolculuk durumunu değiştirmesi: başlat / bitir / iptal et.
// action: "start" | "finish" | "cancel"  (RIDE_TRANSITIONS'taki anahtarlar)
async function changeRideStatus(req, res, action) {
  const { id } = req.params;
  const transition = RIDE_TRANSITIONS[action];

  if (!UUID_REGEX.test(id)) {
    return res.status(404).json({ error: "Yolculuk bulunamadı.", code: "RIDE_NOT_FOUND" });
  }

  const client = await pool.connect();

  async function rollbackWith(status, message, code) {
    await client.query("ROLLBACK");
    return res.status(status).json({ error: message, code });
  }

  try {
    await client.query("BEGIN");

    // Satırı kilitle: bu sırada gelen koltuk istekleri beklesin.
    const rideResult = await client.query(
      "SELECT id, driver_id, status, departure_time FROM rides WHERE id = $1 FOR UPDATE",
      [id],
    );
    const ride = rideResult.rows[0];

    if (!ride) {
      return rollbackWith(404, "Yolculuk bulunamadı.", "RIDE_NOT_FOUND");
    }
    if (ride.driver_id !== req.user.id) {
      return rollbackWith(403, "Bu işlemi sadece ilan sahibi yapabilir.", "NOT_RIDE_OWNER");
    }
    if (!transition.from.includes(ride.status)) {
      return rollbackWith(409, `Yolculuk şu an ${RIDE_STATUS_LABELS[ride.status]}; bu işlem yapılamaz.`, "INVALID_RIDE_STATUS");
    }

    // Başlatma: kalkış saatinin ± RIDE_START_WINDOW_MINUTES (10) dakikası içinde.
    if (action === "start") {
      const departure = new Date(ride.departure_time).getTime();
      const windowMs = RIDE_START_WINDOW_MINUTES * 60 * 1000;
      if (Date.now() < departure - windowMs) {
        return rollbackWith(
          409,
          `Yolculuk en erken kalkıştan ${RIDE_START_WINDOW_MINUTES} dakika önce başlatılabilir.`,
          "RIDE_START_TOO_EARLY",
        );
      }
      if (Date.now() > departure + windowMs) {
        return rollbackWith(
          409,
          `Yolculuk en geç kalkıştan ${RIDE_START_WINDOW_MINUTES} dakika sonra başlatılabilir; bu süre geçti. İlanı iptal edebilirsin.`,
          "RIDE_START_TOO_LATE",
        );
      }
    }

    let affectedBookings = 0;

    // Başlarken: hâlâ yanıt bekleyen istekler reddedilir (araç yola çıktı).
    if (action === "start") {
      const rejected = await client.query(
        `UPDATE bookings SET status = 'rejected', responded_at = now()
         WHERE ride_id = $1 AND status = 'pending'`,
        [id],
      );
      affectedBookings = rejected.rowCount;
    }

    // İptalde: bekleyen ve onaylı bütün istekler "ride_cancelled" olur.
    if (action === "cancel") {
      const cancelled = await client.query(
        `UPDATE bookings SET status = 'ride_cancelled', responded_at = now()
         WHERE ride_id = $1 AND status IN ('pending', 'confirmed')`,
        [id],
      );
      affectedBookings = cancelled.rowCount;
    }

    // Sütun adı kullanıcıdan değil, RIDE_TRANSITIONS'tan geliyor; bu yüzden metne eklemek güvenli.
    const updated = await client.query(
      `UPDATE rides SET status = $2, ${transition.timestampColumn} = now()
       WHERE id = $1
       RETURNING *`,
      [id, transition.to],
    );

    await logAction(client, {
      userId: req.user.id,
      action: `ride.${transition.to}`,
      details: { rideId: id, affectedBookings },
      req,
    });

    await client.query("COMMIT");
    // Canlı haritası açık olanlar (sürücü, yolcular, adminler) durumu anında görsün.
    await broadcastRideEvent(id, "ride:status", { rideId: id, status: transition.to });
    res.json({ message: transition.message, ride: updated.rows[0], affectedBookings });
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// POST /api/rides/:id/start  → yolculuğu başlat
router.post("/:id/start", (req, res) => changeRideStatus(req, res, "start"));

// POST /api/rides/:id/finish → yolculuğu bitir
router.post("/:id/finish", (req, res) => changeRideStatus(req, res, "finish"));

// POST /api/rides/:id/cancel → ilanı iptal et
router.post("/:id/cancel", (req, res) => changeRideStatus(req, res, "cancel"));

export default router;