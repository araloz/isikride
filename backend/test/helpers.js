// Testlerin ortak yardımcıları: istek atma, hızlıca kullanıcı / ilan / istek oluşturma.
import request from "supertest";
import bcrypt from "bcryptjs";
import { app } from "../app.js";
import { pool } from "../db.js";
import { createToken } from "../utils/token.js";

export { pool };
export const PASSWORD = "gizli1234";
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

// Giriş yapmış ya da yapmamış biri olarak istek at:
//   await api().get("/api/rides")                → token'sız
//   await api(user).post("/api/rides").send(...)  → user'ın token'ıyla
export function api(user) {
  const agent = request(app);
  if (!user) return agent;
  const withToken = (method) => (url) => agent[method](url).set("Authorization", `Bearer ${user.token}`);
  return { get: withToken("get"), post: withToken("post"), patch: withToken("patch") };
}

// Her test kendi kullanıcılarını oluşturur; e-postalar çakışmasın diye sayaç.
let counter = 0;
const unique = () => `${Date.now().toString(36)}${++counter}`;

// Veritabanına doğrudan kullanıcı ekler (kayıt adımlarını her testte tekrarlamamak için).
// options: { name, role: "admin", verified: false, suspended: true }
export async function createUser(options = {}) {
  const id = unique();
  const email = options.email || `t${id}@isik.edu.tr`;
  const result = await pool.query(
    `INSERT INTO users (full_name, student_id, email, password_hash, email_verified, role, suspended_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, full_name, email, role`,
    [
      options.name || `Test ${id}`,
      `S${id}`,
      email,
      passwordHash,
      options.verified ?? true,
      options.role || "student",
      options.suspended ? new Date() : null,
    ],
  );
  const user = result.rows[0];
  return { ...user, token: createToken(user) };
}

// Geçerli bir ilan gövdesi. minutesFromNow: kalkışa kaç dakika var.
export function rideBody(overrides = {}, minutesFromNow = 120) {
  return {
    originName: "Işık Üni. Şile",
    originLat: 41.1754,
    originLng: 29.6046,
    destinationName: "Kadıköy",
    destinationLat: 40.9903,
    destinationLng: 29.0291,
    departureTime: new Date(Date.now() + minutesFromNow * 60 * 1000).toISOString(),
    totalSeats: 3,
    costType: "free",
    ...overrides,
  };
}

// API ile ilan oluşturur, ilanı döndürür.
export async function createRide(driver, overrides = {}, minutesFromNow = 120) {
  const res = await api(driver).post("/api/rides").send(rideBody(overrides, minutesFromNow));
  if (res.status !== 201) throw new Error(`İlan oluşturulamadı: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.ride;
}

// API ile koltuk isteği oluşturur. (Ücretli ilanda yolcu "elden ödeme" uyarısını onaylamış sayılır.)
export async function requestSeat(passenger, ride, seats = 1) {
  const res = await api(passenger).post("/api/bookings").send({ rideId: ride.id, seats, costAcknowledged: true });
  if (res.status !== 201) throw new Error(`İstek oluşturulamadı: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.booking;
}

// Sürücü + onaylı yolcu + yola çıkabilecek (5 dk sonra kalkan) bir ilan hazırlar.
export async function confirmedTrip() {
  const driver = await createUser({ name: "Sürücü" });
  const passenger = await createUser({ name: "Yolcu" });
  const ride = await createRide(driver, {}, 5);
  const booking = await requestSeat(passenger, ride);
  await api(driver).post(`/api/bookings/${booking.id}/approve`);
  return { driver, passenger, ride, booking };
}

// Yukarıdakinin tamamlanmış (done) hâli: değerlendirme testleri için.
export async function finishedTrip() {
  const trip = await confirmedTrip();
  await api(trip.driver).post(`/api/rides/${trip.ride.id}/start`);
  await api(trip.driver).post(`/api/rides/${trip.ride.id}/finish`);
  return trip;
}

export async function getRide(id) {
  const result = await pool.query("SELECT * FROM rides WHERE id = $1", [id]);
  return result.rows[0];
}

// Bu adrese giden son mail (sahte mail sunucusu yakalar). Gönderim arka planda
// yapılabildiği için kısa bir süre bekler.
export async function lastMailTo(email) {
  for (let i = 0; i < 50; i++) {
    const mail = globalThis.sentMails.findLast((m) => m.to === email);
    if (mail) return mail;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`${email} adresine mail gelmedi.`);
}

// Bütün tabloları boşaltır (sayı kontrol eden testlerden önce).
export async function clearDatabase() {
  const tables = await pool.query(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'",
  );
  await pool.query(`TRUNCATE ${tables.rows.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
}
