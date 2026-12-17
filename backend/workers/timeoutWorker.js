import { pool } from "../db.js";
import { releaseSeats } from "../utils/seats.js";
import { logAction } from "../utils/audit.js";
import { RIDE_START_WINDOW_MINUTES, TIMEOUT_SWEEP_INTERVAL_MS } from "../utils/constants.js";
import { broadcastRideEvent } from "../realtime/socket.js";

// Admin panelinde ve /api/health'te göstermek için son çalışma bilgisi.
const status = { lastRunAt: null, lastCancelledCount: 0, lastAutoCancelledRides: 0, lastError: null };
let running = false;

// Süresi dolmuş BEKLEYEN istekleri bulur, "timeout_cancelled" yapar ve koltukları geri verir.
// (Testler de doğrudan çağırabilsin diye dışa açık.)
export async function sweepExpiredBookings() {
  // Bir önceki tur hâlâ sürüyorsa yenisini başlatma.
  if (running) return;
  running = true;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const expired = await client.query(
      `UPDATE bookings
       SET status = 'timeout_cancelled', responded_at = now()
       WHERE status = 'pending' AND expires_at <= now()
       RETURNING id, ride_id, seats_requested`,
    );

      for (const booking of expired.rows) {
        await releaseSeats(client, booking.ride_id, booking.seats_requested);
        await logAction(client, {
        action: "booking.timeout_cancelled",
        details: { bookingId: booking.id, rideId: booking.ride_id },
      });
    }

    await client.query("COMMIT");

    status.lastCancelledCount = expired.rowCount;
    status.lastError = null;
    if (expired.rowCount > 0) {
      console.log(`⏱  ${expired.rowCount} koltuk isteği zaman aşımıyla iptal edildi.`);
    }
  } catch (err) {
    await client.query("ROLLBACK");
    status.lastError = err.message;
    console.error("Timeout worker hatası:", err.message);
  } finally {
    client.release();
    status.lastRunAt = new Date().toISOString();
    running = false;
  }
}

// Kalkıştan RIDE_START_WINDOW_MINUTES (10) dakika geçtiği hâlde başlatılmamış ilanları
// otomatik iptal eder (istekler "ilan iptal edildi" olur). İlanın ONAYLI yolcusu varsa
// (yani birileri gerçekten bekletildiyse) sürücüye ceza olarak 0 yıldızlık bir sistem
// değerlendirmesi yazar ve ortalama puanını günceller. Yolcusuz ilan cezasız iptal edilir.
// (Testler de doğrudan çağırabilsin diye dışa açık.)
let ridesRunning = false;
export async function sweepUnstartedRides() {
  if (ridesRunning) return;
  ridesRunning = true;

  const client = await pool.connect();
  let cancelledRides = [];
  try {
    await client.query("BEGIN");

    // SKIP LOCKED: sürücü tam o anda başlatıyorsa (satır kilitliyse) o ilana dokunma.
    const unstarted = await client.query(
      `UPDATE rides SET status = 'cancelled', cancelled_at = now()
       WHERE id IN (
         SELECT id FROM rides
         WHERE status IN ('active', 'full')
           AND departure_time < now() - make_interval(mins => $1)
         FOR UPDATE SKIP LOCKED
       )
       RETURNING id, driver_id, departure_time`,
      [RIDE_START_WINDOW_MINUTES],
    );
    cancelledRides = unstarted.rows;

    for (const ride of cancelledRides) {
      // İptalden ÖNCE: kaç onaylı yolcu bekletildi?
      const confirmed = await client.query(
        "SELECT count(*)::int AS n FROM bookings WHERE ride_id = $1 AND status = 'confirmed'",
        [ride.id],
      );
      const confirmedPassengers = confirmed.rows[0].n;

      const bookings = await client.query(
        `UPDATE bookings SET status = 'ride_cancelled', responded_at = now()
         WHERE ride_id = $1 AND status IN ('pending', 'confirmed')`,
        [ride.id],
      );

      // Ceza (sadece onaylı yolcu varsa): yazarı olmayan (sistem) 0 yıldızlık değerlendirme.
      // Aynı ilan için ikinci kez yazılmaz.
      const penalized = confirmedPassengers > 0;
      if (penalized) {
        await client.query(
          `INSERT INTO reviews (ride_id, author_id, target_id, rating_score, is_penalty)
           VALUES ($1, NULL, $2, 0, true)
           ON CONFLICT DO NOTHING`,
          [ride.id, ride.driver_id],
        );
        await client.query(
          `UPDATE users
           SET avg_rating = (SELECT ROUND(AVG(rating_score), 2) FROM reviews WHERE target_id = $1)
           WHERE id = $1`,
          [ride.driver_id],
        );
      }

      await logAction(client, {
        action: "ride.auto_cancelled",
        details: {
          rideId: ride.id,
          driverId: ride.driver_id,
          affectedBookings: bookings.rowCount,
          confirmedPassengers,
          penalty: penalized ? 0 : null,
        },
      });
    }

    await client.query("COMMIT");
    status.lastAutoCancelledRides = cancelledRides.length;
    if (cancelledRides.length > 0) {
      console.log(`🚫 ${cancelledRides.length} ilan başlatılmadığı için otomatik iptal edildi.`);
    }
  } catch (err) {
    await client.query("ROLLBACK");
    cancelledRides = [];
    status.lastError = err.message;
    console.error("Başlamayan ilan temizliği hatası:", err.message);
  } finally {
    client.release();
    ridesRunning = false;
  }

  // Ekranı açık olan sürücü ve yolculara anında haber ver (kayıt işlendikten SONRA).
  for (const ride of cancelledRides) {
    await broadcastRideEvent(ride.id, "ride:status", { rideId: ride.id, status: "cancelled", autoCancelled: true })
      .catch((err) => console.error("ride:status yayınlanamadı:", err.message));
  }
}

async function sweepAll() {
  await sweepExpiredBookings();
  await sweepUnstartedRides();
}

export function startTimeoutWorker() {
  sweepAll(); // açılışta hemen bir kez (sunucu kapalıyken dolanlar için)
  setInterval(sweepAll, TIMEOUT_SWEEP_INTERVAL_MS);
  console.log(`Timeout worker başladı (her ${TIMEOUT_SWEEP_INTERVAL_MS / 1000} sn).`);
}

export function getTimeoutWorkerStatus() {
  return status;
}