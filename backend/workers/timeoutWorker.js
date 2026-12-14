import { pool } from "../db.js";
import { releaseSeats } from "../utils/seats.js";
import { logAction } from "../utils/audit.js";
import { TIMEOUT_SWEEP_INTERVAL_MS } from "../utils/constants.js";

// Admin panelinde ve /api/health'te göstermek için son çalışma bilgisi.
const status = { lastRunAt: null, lastCancelledCount: 0, lastError: null };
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

export function startTimeoutWorker() {
  sweepExpiredBookings(); // açılışta hemen bir kez (sunucu kapalıyken dolanlar için)
  setInterval(sweepExpiredBookings, TIMEOUT_SWEEP_INTERVAL_MS);
  console.log(`Timeout worker başladı (her ${TIMEOUT_SWEEP_INTERVAL_MS / 1000} sn).`);
}

export function getTimeoutWorkerStatus() {
  return status;
}