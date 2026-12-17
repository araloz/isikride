// Demo verisi: sunum ve deneme için hazır kullanıcılar, ilanlar, istekler, puanlar, sohbet ve şikâyetler.
//
// Kullanım (backend klasöründe, tablolar kurulduktan sonra):
//   npm run seed
//
// - Bütün demo hesapları "demo." ile başlar (ör. demo.ahmet@isik.edu.tr), şifreleri: demo1234
// - Tekrar çalıştırılabilir: önce eski demo hesaplarını (ve onlara ait her şeyi) siler, sonra yeniden kurar.
//   Gerçek kullanıcılara dokunmaz.
// - Bekleyen istekler 30 dk sonra zaman aşımıyla düşer; sunumdan hemen önce bir kez çalıştırmak iyi olur.
// - Güvenlik: localhost dışındaki bir veritabanına (ör. canlı) sadece "npm run seed -- --yes" ile yazar.
import bcrypt from "bcryptjs";
import { pool } from "../db.js";
import { logAction } from "../utils/audit.js";
import { BOOKING_TIMEOUT_MS } from "../utils/constants.js";

const PASSWORD = "demo1234";
const DEMO_EMAIL = "demo.%@isik.edu.tr";

const host = new URL(process.env.DATABASE_URL).hostname;
const isLocal = ["localhost", "127.0.0.1", "::1"].includes(host);
if (!isLocal && !process.argv.includes("--yes")) {
  console.error(`Veritabanı bu bilgisayarda değil (${host}). Yine de demo verisi eklemek için: npm run seed -- --yes`);
  process.exit(1);
}

// ---- Yerler (gerçek koordinatlar) ----
const P = {
  sile: { name: "Işık Üni. Şile Kampüsü", lat: 41.1754, lng: 29.6046 },
  maslak: { name: "Işık Üni. Maslak Kampüsü", lat: 41.1095, lng: 29.0236 },
  kadikoy: { name: "Kadıköy İskele", lat: 40.991, lng: 29.023 },
  uskudar: { name: "Üsküdar Marmaray", lat: 41.0255, lng: 29.015 },
  umraniye: { name: "Ümraniye Metro", lat: 41.0269, lng: 29.096 },
  besiktas: { name: "Beşiktaş Meydan", lat: 41.043, lng: 29.007 },
  taksim: { name: "Taksim Meydanı", lat: 41.037, lng: 28.985 },
  atasehir: { name: "Ataşehir Bulvarı", lat: 40.9923, lng: 29.1244 },
  levent: { name: "Levent Metro", lat: 41.082, lng: 29.011 },
  cekmekoy: { name: "Çekmeköy Metro", lat: 41.033, lng: 29.183 },
};

const minutes = (m) => new Date(Date.now() + m * 60 * 1000);
const HOUR = 60;
const DAY = 24 * HOUR;

// Türkiye saatiyle "bugünden days gün sonra, saat hhmm" (ör. at(1, "08:30") → yarın 08:30).
// Böylece betik gece çalıştırılsa bile ilanlar gerçekçi saatlerde olur.
function at(days, hhmm) {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" }); // "2026-12-14"
  return new Date(new Date(`${today}T${hhmm}:00+03:00`).getTime() + days * DAY * 60 * 1000);
}

const client = await pool.connect();
try {
  await client.query("BEGIN");

  // ---- 0) Eski demo verisini sil (ilan, istek, mesaj, puan... hepsi ON DELETE CASCADE ile gider) ----
  const removed = await client.query("DELETE FROM users WHERE email LIKE $1", [DEMO_EMAIL]);
  if (removed.rowCount > 0) console.log(`Eski demo verisi silindi (${removed.rowCount} hesap).`);

  // ---- 1) Kullanıcılar ----
  const hash = await bcrypt.hash(PASSWORD, 10);
  async function user(key, fullName, extra = {}) {
    const result = await client.query(
      `INSERT INTO users (full_name, student_id, email, password_hash, email_verified, role,
                          bio, preferences, driver_preferences, car_model, car_color, car_plate, created_at)
       VALUES ($1, $2, $3, $4, true, $5, $6, $7, $8, $9, $10, $11, now() - make_interval(days => $12))
       RETURNING id, full_name`,
      [
        fullName, extra.studentId, `demo.${key}@isik.edu.tr`, hash, extra.role || "student",
        extra.bio || null, extra.preferences || [], extra.driverPreferences || [],
        extra.car?.[0] || null, extra.car?.[1] || null,
        extra.car?.[2] || null, extra.daysAgo ?? 30,
      ],
    );
    return result.rows[0];
  }

  const admin = await user("admin", "Demo Yönetici", { studentId: "DEMO0000", role: "admin" });
  const ahmet = await user("ahmet", "Ahmet Yılmaz", {
    studentId: "DEMO2101", car: ["Fiat Egea", "Beyaz", "34 IRK 101"],
    preferences: ["music", "chatty"], driverPreferences: ["no_smoking", "music", "luggage"],
    bio: "Bilgisayar Mühendisliği 4. sınıf. Her gün Kadıköy'den Şile'ye gidiyorum.",
  });
  const zeynep = await user("zeynep", "Zeynep Kaya", {
    studentId: "DEMO2102", car: ["Renault Clio", "Kırmızı", "34 IRK 202"],
    preferences: ["quiet"], driverPreferences: ["quiet", "no_smoking"],
    bio: "Maslak kampüsündeyim, akşamları Taksim tarafına dönüyorum.",
  });
  const mert = await user("mert", "Mert Demir", {
    studentId: "DEMO2103", car: ["Toyota Corolla", "Gri", "34 IRK 303"],
    preferences: ["chatty", "pets_ok"], driverPreferences: ["chatty", "pets_ok", "luggage"],
  });
  const elif = await user("elif", "Elif Şahin", { studentId: "DEMO2201", preferences: ["no_smoking"], bio: "Psikoloji 2. sınıf." });
  const can = await user("can", "Can Öztürk", { studentId: "DEMO2202", preferences: ["music", "chatty"] });
  const deniz = await user("deniz", "Deniz Arslan", { studentId: "DEMO2203", daysAgo: 3 });
  const ece = await user("ece", "Ece Koç", { studentId: "DEMO2204", preferences: ["pet_allergy"], daysAgo: 1 });

  for (const u of [admin, ahmet, zeynep, mert, elif, can, deniz, ece]) {
    await logAction(client, { userId: u.id, action: "user.registered" });
  }

  // ---- 2) İlanlar ve istekler ----
  async function ride(driver, from, to, departure, seats, options = {}) {
    const result = await client.query(
      `INSERT INTO rides (driver_id, origin_name, origin_lat, origin_lng, destination_name, dest_lat, dest_lng,
                          departure_time, total_seats, available_seats, status, notes, options, cost_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10, $11, $12, $13)
       RETURNING id, departure_time`,
      [driver.id, from.name, from.lat, from.lng, to.name, to.lat, to.lng, departure, seats,
       options.status || "active", options.notes || null, options.rideOptions || [], options.costType || "free"],
    );
    const r = result.rows[0];
    for (const [i, stop] of (options.stops || []).entries()) {
      await client.query(
        `INSERT INTO route_waypoints (ride_id, stop_order, stop_name, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5)`,
        [r.id, i + 1, stop.name, stop.lat, stop.lng],
      );
    }
    await logAction(client, { userId: driver.id, action: "ride.created", details: { rideId: r.id, from: from.name, to: to.name } });
    return { ...r, driver, seats };
  }

  // Koltuk isteği. pending/confirmed koltuk ayırır; koltuk biterse ilan "full" olur.
  async function booking(r, passenger, status, seats = 1, pickupPoint = null) {
    const expiresAt = new Date(Math.min(Date.now() + BOOKING_TIMEOUT_MS, new Date(r.departure_time).getTime()));
    const result = await client.query(
      `INSERT INTO bookings (ride_id, passenger_id, seats_requested, status, pickup_point, expires_at,
                             requested_at, responded_at)
       VALUES ($1, $2, $3, $4::varchar, $5, $6, now() - interval '10 minutes',
               CASE WHEN $4::varchar = 'pending' THEN NULL ELSE now() - interval '5 minutes' END)
       RETURNING id`,
      [r.id, passenger.id, seats, status, pickupPoint, expiresAt],
    );
    if (status === "pending" || status === "confirmed") {
      await client.query(
        `UPDATE rides SET available_seats = available_seats - $2,
                status = CASE WHEN available_seats - $2 = 0 AND status = 'active' THEN 'full' ELSE status END
         WHERE id = $1`,
        [r.id, seats],
      );
    }
    await logAction(client, { userId: passenger.id, action: `booking.${status === "pending" ? "requested" : status}`, details: { rideId: r.id } });
    return result.rows[0];
  }

  // Yaklaşan ilanlar
  const r1 = await ride(ahmet, P.sile, P.kadikoy, at(1, "17:30"), 3, {
    stops: [P.umraniye], notes: "Ümraniye Metro'da da durabilirim.",
    rideOptions: ["large_items", "no_smoking", "music"], costType: "paid",
  });
  const r1Elif = await booking(r1, elif, "confirmed", 1, "Kampüs ana kapı");
  await booking(r1, can, "pending", 1, "Kampüs otoparkı");

  const r2 = await ride(zeynep, P.maslak, P.taksim, at(2, "18:00"), 2, {
    notes: "Ders çıkışı 17:30 gibi.", rideOptions: ["small_bag_only", "no_smoking", "quiet"],
  });
  await booking(r2, deniz, "confirmed");
  await booking(r2, ece, "confirmed");                       // → dolu

  await ride(mert, P.atasehir, P.sile, at(2, "08:15"), 4, {
    stops: [P.cekmekoy], rideOptions: ["large_items", "pets_ok", "food_ok", "chatty"], costType: "paid",
  });
  const r4 = await ride(ahmet, P.kadikoy, P.sile, at(1, "08:00"), 3, {
    stops: [P.uskudar, P.umraniye], rideOptions: ["no_luggage", "no_smoking", "music", "chatty"],
  });
  await booking(r4, ece, "pending", 1, "Üsküdar Marmaray çıkışı");
  await ride(zeynep, P.levent, P.maslak, at(1, "08:30"), 3, { rideOptions: ["no_smoking", "food_ok"] });

  // İptal edilmiş ilan
  const cancelled = await ride(mert, P.taksim, P.sile, at(3, "09:00"), 3, { status: "cancelled" });
  await client.query("UPDATE rides SET cancelled_at = now() - interval '1 hour' WHERE id = $1", [cancelled.id]);
  await booking(cancelled, elif, "ride_cancelled");

  // Şu an yolda olan yolculuk (yönetici "Canlı" haritasında görünür)
  const live = await ride(mert, P.sile, P.uskudar, minutes(-20), 3, { status: "in_progress" });
  const liveCan = await booking(live, can, "confirmed", 1, "Kampüs ana kapı");
  const trail = [];
  for (let i = 0; i <= 8; i++) {
    const t = (i / 8) * 0.35; // yolun %35'i gidildi
    trail.push({
      lat: P.sile.lat + (P.uskudar.lat - P.sile.lat) * t,
      lng: P.sile.lng + (P.uskudar.lng - P.sile.lng) * t,
      at: minutes(-(8 - i) * 2),
    });
  }
  for (const point of trail) {
    await client.query(
      `INSERT INTO ride_locations (ride_id, latitude, longitude, speed_kmh, accuracy_m, recorded_at)
       VALUES ($1, $2, $3, 72, 10, $4)`,
      [live.id, point.lat, point.lng, point.at],
    );
  }
  const last = trail.at(-1);
  await client.query(
    `UPDATE rides SET started_at = now() - interval '18 minutes', last_lat = $2, last_lng = $3,
            last_location_at = now(), remaining_distance_m = 38000, eta_at = now() + interval '35 minutes',
            eta_updated_at = now()
     WHERE id = $1`,
    [live.id, last.lat, last.lng],
  );

  // Tamamlanmış yolculuklar
  async function finished(driver, from, to, daysAgo, passengers) {
    const r = await ride(driver, from, to, at(-daysAgo, "08:00"), 3, { status: "done" });
    await client.query(
      `UPDATE rides SET started_at = departure_time, finished_at = departure_time + interval '55 minutes'
       WHERE id = $1`,
      [r.id],
    );
    for (const p of passengers) await booking(r, p, "confirmed");
    return r;
  }
  const d1 = await finished(ahmet, P.kadikoy, P.sile, 2, [elif, deniz]);
  const d2 = await finished(zeynep, P.sile, P.atasehir, 5, [can]);
  const d3 = await finished(mert, P.maslak, P.besiktas, 3, [ece]);

  // ---- 3) Puanlar ----
  async function review(r, author, target, rating, tags = [], comment = null) {
    await client.query(
      `INSERT INTO reviews (ride_id, author_id, target_id, rating_score, tags, comment)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [r.id, author.id, target.id, rating, tags, comment],
    );
  }
  await review(d1, elif, ahmet, 5, ["punctual", "safe_driving", "friendly"], "Tam saatinde geldi, çok rahat bir yolculuktu.");
  await review(d1, deniz, ahmet, 4, ["good_route"]);
  await review(d1, ahmet, elif, 5, ["punctual", "respectful"]);
  await review(d2, can, zeynep, 5, ["clean_car", "safe_driving"], "Araba tertemizdi, teşekkürler!");
  await review(d2, zeynep, can, 4, ["friendly"]);
  await review(d3, mert, ece, 5, ["respectful"]);
  // Bekleyen puanlamalar: Ahmet → Deniz, Ece → Mert ("Puanla" ekranında görünür)

  await client.query(
    `UPDATE users u SET avg_rating = (SELECT round(avg(rating_score), 2) FROM reviews WHERE target_id = u.id)
     WHERE email LIKE $1`,
    [DEMO_EMAIL],
  );

  // ---- 4) Sohbetler ----
  async function chat(bookingId, messages) {
    for (const [i, [sender, body]] of messages.entries()) {
      await client.query(
        `INSERT INTO messages (booking_id, sender_id, body, created_at, read_at)
         VALUES ($1, $2, $3, now() - make_interval(mins => $4), $5)`,
        // Son mesaj okunmamış kalsın (rozet görünsün).
        [bookingId, sender.id, body, (messages.length - i) * 3, i < messages.length - 1 ? new Date() : null],
      );
    }
  }
  await chat(r1Elif.id, [
    [elif, "Merhaba! Ana kapıda bekleyeceğim, sorun olur mu?"],
    [ahmet, "Merhaba Elif, olur tabii. Beyaz Egea, plaka 34 IRK 101."],
    [elif, "Süper, teşekkürler 🙏"],
    [ahmet, "5 dk erken çıkabilirim, haber veririm."],
  ]);
  await chat(liveCan.id, [
    [can, "Yola çıktık mı?"],
    [mert, "Evet, 35 dk'ya Üsküdar'dayız."],
  ]);

  // ---- 5) Şikâyetler ----
  await client.query(
    `INSERT INTO flags (reporter_id, ride_id, reported_user_id, reason, description)
     VALUES ($1, $2, $3, 'unsafe_driving', 'Otoyolda çok hızlı gitti, birkaç kez uyardım.')`,
    [ece.id, d3.id, mert.id],
  );
  await client.query(
    `INSERT INTO flags (reporter_id, ride_id, reported_user_id, reason, description, status, admin_note, resolved_by, resolved_at)
     VALUES ($1, $2, $3, 'no_show', 'Buluşma noktasına 10 dk geç geldi.', 'resolved', 'Kullanıcıyla konuşuldu, uyarıldı.', $4, now() - interval '1 day')`,
    [zeynep.id, d2.id, can.id, admin.id],
  );

  await client.query("COMMIT");

  console.log("\nDemo verisi hazır ✓\n");
  console.log("Bütün hesapların şifresi:", PASSWORD);
  console.table([
    { hesap: "demo.admin@isik.edu.tr", rol: "Yönetici", not: "Yönetici paneli: 1 açık şikâyet, 1 yolda yolculuk" },
    { hesap: "demo.ahmet@isik.edu.tr", rol: "Sürücü", not: "1 bekleyen istek, okunmamış mesaj yok" },
    { hesap: "demo.zeynep@isik.edu.tr", rol: "Sürücü", not: "Dolu bir ilan (2/2)" },
    { hesap: "demo.mert@isik.edu.tr", rol: "Sürücü", not: "Şu an yolda (canlı takip)" },
    { hesap: "demo.elif@isik.edu.tr", rol: "Yolcu", not: "Onaylı yolculuk + 1 okunmamış mesaj" },
    { hesap: "demo.can@isik.edu.tr", rol: "Yolcu", not: "Şu an yolda, canlı takibi izleyebilir" },
    { hesap: "demo.deniz@isik.edu.tr", rol: "Yolcu", not: "Onaylı yolculuk (2 gün sonra)" },
    { hesap: "demo.ece@isik.edu.tr", rol: "Yolcu", not: "Bekleyen istek + puanlanacak sürücü" },
  ]);
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Demo verisi eklenemedi:", err.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
