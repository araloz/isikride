// Kayıt, giriş, oturum ve şifre sıfırlama kuralları.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { api, createRide, createUser, lastMailTo, pool, PASSWORD, requestSeat } from "./helpers.js";

let n = 0;
const newEmail = (domain = "isik.edu.tr") => `kayit${Date.now().toString(36)}${++n}@${domain}`;
const newStudentNo = () => `K${Date.now().toString(36)}${++n}`;

// Kayıt formunu gönderir; maildeki 6 haneli kodu döndürür.
async function startRegistration(email, studentNumber = newStudentNo()) {
  const res = await api().post("/api/auth/register").send({
    fullName: "Yeni Öğrenci",
    studentNumber,
    email,
    password: PASSWORD,
  });
  assert.equal(res.status, 202, JSON.stringify(res.body));
  const mail = await lastMailTo(email);
  return mail.subject.match(/\d{6}/)[0];
}

describe("Kayıt", () => {
  it("@isik.edu.tr adresiyle kayıt olunur: maile kod gelir, kod doğruysa hesap açılır", async () => {
    const email = newEmail();
    const code = await startRegistration(email);

    const res = await api().post("/api/auth/register/verify").send({ email, code });
    assert.equal(res.status, 201);
    assert.ok(res.body.token, "giriş anahtarı (token) dönmeli");

    const user = await pool.query("SELECT email_verified, role FROM users WHERE email = $1", [email]);
    assert.equal(user.rows[0].email_verified, true);
    assert.equal(user.rows[0].role, "student");
  });

  it("@isikun.edu.tr (eğitim görevlisi) öğrenci numarasız kayıt olur; gönderilen numara kaydedilmez", async () => {
    // Numara hiç gönderilmeden
    const email = newEmail("isikun.edu.tr");
    const res = await api().post("/api/auth/register").send({ fullName: "Dr. Hoca", email, password: PASSWORD });
    assert.equal(res.status, 202, JSON.stringify(res.body));
    const code = (await lastMailTo(email)).subject.match(/\d{6}/)[0];
    const verified = await api().post("/api/auth/register/verify").send({ email, code });
    assert.equal(verified.status, 201);
    const user = await pool.query("SELECT id, student_id FROM users WHERE email = $1", [email]);
    assert.equal(user.rows[0].student_id, null);

    // Herkese açık profilde "eğitim görevlisi" bilgisi var, e-posta yok.
    const pub = await api({ token: verified.body.token }).get(`/api/users/${user.rows[0].id}`);
    assert.equal(pub.body.user.is_staff, true);
    assert.equal(pub.body.user.email, undefined);

    // İkinci eğitim görevlisi de (iki NULL çakışmaz); numara gönderse bile boş kalır.
    const email2 = newEmail("isikun.edu.tr");
    const code2 = await startRegistration(email2, "HOCA123");
    assert.equal((await api().post("/api/auth/register/verify").send({ email: email2, code: code2 })).status, 201);
    const user2 = await pool.query("SELECT student_id FROM users WHERE email = $1", [email2]);
    assert.equal(user2.rows[0].student_id, null);
  });

  it("@isik.edu.tr (öğrenci) için öğrenci numarası zorunlu", async () => {
    const res = await api().post("/api/auth/register").send({ fullName: "Öğrenci", email: newEmail(), password: PASSWORD });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "MISSING_FIELDS");
  });

  it("üniversite dışı adres (gmail) reddedilir", async () => {
    const res = await api().post("/api/auth/register").send({
      fullName: "Dışarıdan", studentNumber: newStudentNo(), email: "biri@gmail.com", password: PASSWORD,
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "EMAIL_DOMAIN_NOT_ALLOWED");
  });

  it("eksik alan ya da 8 karakterden kısa şifre reddedilir", async () => {
    const missing = await api().post("/api/auth/register").send({ email: newEmail(), password: PASSWORD });
    assert.equal(missing.status, 400);

    const shortPassword = await api().post("/api/auth/register").send({
      fullName: "Kısa", studentNumber: newStudentNo(), email: newEmail(), password: "1234",
    });
    assert.equal(shortPassword.status, 400);
  });

  it("kayıtlı e-posta ya da öğrenci numarasıyla ikinci kayıt reddedilir", async () => {
    const existing = await createUser();
    const sameEmail = await api().post("/api/auth/register").send({
      fullName: "Kopya", studentNumber: newStudentNo(), email: existing.email.toUpperCase(), password: PASSWORD,
    });
    assert.equal(sameEmail.status, 409);
    assert.equal(sameEmail.body.code, "ACCOUNT_EXISTS");

    const studentNo = (await pool.query("SELECT student_id FROM users WHERE id = $1", [existing.id])).rows[0].student_id;
    const sameNumber = await api().post("/api/auth/register").send({
      fullName: "Kopya", studentNumber: studentNo, email: newEmail(), password: PASSWORD,
    });
    assert.equal(sameNumber.status, 409);
  });

  it("yanlış kodla hesap açılmaz, kalan deneme hakkı söylenir", async () => {
    const email = newEmail();
    const code = await startRegistration(email);
    const wrong = code === "000000" ? "111111" : "000000";

    const res = await api().post("/api/auth/register/verify").send({ email, code: wrong });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "CODE_INVALID");
    assert.equal(res.body.attemptsLeft, 4);

    const user = await pool.query("SELECT 1 FROM users WHERE email = $1", [email]);
    assert.equal(user.rowCount, 0);
  });

  it("5 yanlış denemeden sonra doğru kod da kabul edilmez", async () => {
    const email = newEmail();
    const code = await startRegistration(email);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) {
      await api().post("/api/auth/register/verify").send({ email, code: wrong });
    }
    const res = await api().post("/api/auth/register/verify").send({ email, code });
    assert.equal(res.status, 429);
    assert.equal(res.body.code, "TOO_MANY_ATTEMPTS");
  });

  it("yeni kod en fazla dakikada bir istenebilir", async () => {
    const email = newEmail();
    await startRegistration(email);
    const res = await api().post("/api/auth/register/resend").send({ email });
    assert.equal(res.status, 429);
    assert.equal(res.body.code, "RESEND_TOO_SOON");
  });
});

describe("Giriş", () => {
  it("doğru şifreyle giriş yapılır (e-postanın büyük/küçük harfi önemsiz)", async () => {
    const user = await createUser();
    const res = await api().post("/api/auth/login").send({ email: user.email.toUpperCase(), password: PASSWORD });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.id, user.id);
  });

  it("yanlış şifre ve kayıtsız e-posta AYNI hatayı alır (kimin kayıtlı olduğu anlaşılmasın)", async () => {
    const user = await createUser();
    const wrongPassword = await api().post("/api/auth/login").send({ email: user.email, password: "yanlis-sifre" });
    const unknownEmail = await api().post("/api/auth/login").send({ email: "yok@isik.edu.tr", password: PASSWORD });
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPassword.body.error, unknownEmail.body.error);
  });

  it("askıdaki hesap giriş yapamaz", async () => {
    const user = await createUser({ suspended: true });
    const res = await api().post("/api/auth/login").send({ email: user.email, password: PASSWORD });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "ACCOUNT_SUSPENDED");
  });
});

describe("Oturum (token)", () => {
  it("token'sız ya da sahte token'la korumalı sayfaya girilemez", async () => {
    const noToken = await api().get("/api/auth/me");
    assert.equal(noToken.status, 401);
    assert.equal(noToken.body.code, "AUTH_REQUIRED");

    const fake = await api({ token: "sahte.token.degeri" }).get("/api/auth/me");
    assert.equal(fake.status, 401);
    assert.equal(fake.body.code, "SESSION_INVALID");

    const otherSecret = jwt.sign({ sub: "00000000-0000-0000-0000-000000000000", role: "admin" }, "baska-anahtar");
    const forged = await api({ token: otherSecret }).get("/api/auth/me");
    assert.equal(forged.status, 401);
  });

  it("hesap askıya alınınca elindeki token da geçersiz olur", async () => {
    const user = await createUser();
    assert.equal((await api(user).get("/api/auth/me")).status, 200);

    await pool.query("UPDATE users SET suspended_at = now() WHERE id = $1", [user.id]);
    const res = await api(user).get("/api/auth/me");
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "ACCOUNT_SUSPENDED");
  });

  it("profil bilgileri güncellenebilir", async () => {
    const user = await createUser();
    const res = await api(user).patch("/api/auth/me").send({ bio: "Merhaba!", carModel: "Clio" });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.bio, "Merhaba!");
    assert.equal(res.body.user.car_model, "Clio");
  });
});

describe("Şifre sıfırlama", () => {
  it("kayıtsız e-posta için de aynı cevap döner ve mail gitmez", async () => {
    const before = globalThis.sentMails.length;
    const res = await api().post("/api/auth/forgot-password").send({ email: "kimseyok@isik.edu.tr" });
    assert.equal(res.status, 200);
    assert.match(res.body.message, /kayıtlıysa/);
    assert.equal(globalThis.sentMails.length, before);
  });

  it("maildeki bağlantıyla şifre değişir; eski şifre ve eski oturumlar geçersiz olur, bağlantı tek kullanımlık", async () => {
    const user = await createUser();
    // Şifre değişmeden 10 sn önce verilmiş bir oturum.
    const oldSession = { token: jwt.sign({ sub: user.id, role: user.role, iat: Math.floor(Date.now() / 1000) - 10 }, "test-secret") };
    assert.equal((await api(oldSession).get("/api/auth/me")).status, 200);

    await api().post("/api/auth/forgot-password").send({ email: user.email });
    const mail = await lastMailTo(user.email);
    const token = mail.text.match(/token=([A-Za-z0-9_-]+)/)[1];

    const reset = await api().post("/api/auth/reset-password").send({ token, newPassword: "yeni-sifre-123" });
    assert.equal(reset.status, 200);

    const oldPassword = await api().post("/api/auth/login").send({ email: user.email, password: PASSWORD });
    assert.equal(oldPassword.status, 401);
    const newPassword = await api().post("/api/auth/login").send({ email: user.email, password: "yeni-sifre-123" });
    assert.equal(newPassword.status, 200);

    const stale = await api(oldSession).get("/api/auth/me");
    assert.equal(stale.status, 401);
    assert.equal(stale.body.code, "PASSWORD_CHANGED");

    const again = await api().post("/api/auth/reset-password").send({ token, newPassword: "baska-sifre-123" });
    assert.equal(again.status, 400);
  });
});

describe("Yolcuyken / sürücüyken tercihler", () => {
  it("iki liste ayrı kaydedilir; profilde ve gelen istekte görünür", async () => {
    const driver = await createUser();
    const passenger = await createUser();

    const saved = await api(passenger).patch("/api/auth/me")
      .send({ preferences: ["quiet", "luggage"], driverPreferences: ["no_smoking", "music"] });
    assert.equal(saved.status, 200);
    assert.deepEqual(saved.body.user.preferences, ["quiet", "luggage"]);
    assert.deepEqual(saved.body.user.driver_preferences, ["no_smoking", "music"]);

    // Sadece birini değiştirmek diğerine dokunmaz.
    await api(passenger).patch("/api/auth/me").send({ driverPreferences: [] });
    const me = await api(passenger).get("/api/auth/me");
    assert.deepEqual(me.body.user.preferences, ["quiet", "luggage"]);
    assert.deepEqual(me.body.user.driver_preferences, []);

    // Herkese açık profilde ikisi de var.
    const pub = await api(driver).get(`/api/users/${passenger.id}`);
    assert.deepEqual(pub.body.user.preferences, ["quiet", "luggage"]);
    assert.deepEqual(pub.body.user.driver_preferences, []);

    // Sürücü, gelen istekte yolcunun YOLCU tercihlerini görür.
    const ride = await createRide(driver);
    await requestSeat(passenger, ride);
    const mine = await api(driver).get("/api/rides/mine");
    const booking = mine.body.rides.find((r) => r.id === ride.id).bookings[0];
    assert.deepEqual(booking.passenger_preferences, ["quiet", "luggage"]);
  });

  it("geçersiz ya da çelişen sürücü tercihi reddedilir", async () => {
    const user = await createUser();
    assert.equal((await api(user).patch("/api/auth/me").send({ driverPreferences: ["uçan_araba"] })).status, 400);
    assert.equal((await api(user).patch("/api/auth/me").send({ driverPreferences: ["chatty", "quiet"] })).status, 400);
    assert.equal((await api(user).patch("/api/auth/me").send({ driverPreferences: "music" })).status, 400);
  });
});
