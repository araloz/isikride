// Yolculuk sonrası değerlendirme (puan) ve güvenlik bildirimi (şikâyet).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { api, confirmedTrip, createRide, createUser, finishedTrip, pool, requestSeat } from "./helpers.js";

const review = (rideId, targetId, extra = {}) => ({ rideId, targetId, rating: 5, ...extra });

describe("Değerlendirme", () => {
  it("biten yolculukta yolcu sürücüyü, sürücü yolcuyu puanlayabilir", async () => {
    const { driver, passenger, ride } = await finishedTrip();

    const byPassenger = await api(passenger).post("/api/reviews")
      .send(review(ride.id, driver.id, { tags: ["punctual", "safe_driving"], comment: "Çok iyiydi" }));
    assert.equal(byPassenger.status, 201);

    const byDriver = await api(driver).post("/api/reviews").send(review(ride.id, passenger.id, { rating: 4 }));
    assert.equal(byDriver.status, 201);
  });

  it("ortalama puan doğru hesaplanır", async () => {
    const driver = await createUser();
    const p1 = await createUser();
    const p2 = await createUser();
    const ride = await createRide(driver, {}, 10);
    for (const p of [p1, p2]) {
      const booking = await requestSeat(p, ride);
      await api(driver).post(`/api/bookings/${booking.id}/approve`);
    }
    await api(driver).post(`/api/rides/${ride.id}/start`);
    await api(driver).post(`/api/rides/${ride.id}/finish`);

    await api(p1).post("/api/reviews").send(review(ride.id, driver.id, { rating: 5 }));
    await api(p2).post("/api/reviews").send(review(ride.id, driver.id, { rating: 4 }));

    const profile = await api(p1).get(`/api/users/${driver.id}`);
    assert.equal(profile.body.user.avg_rating, 4.5);
    assert.equal(profile.body.user.review_count, 2);
  });

  it("bitmemiş yolculuk puanlanamaz", async () => {
    const { driver, passenger, ride } = await confirmedTrip();
    const res = await api(passenger).post("/api/reviews").send(review(ride.id, driver.id));
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "RIDE_NOT_COMPLETED");
  });

  it("yolculukta olmayan biri puan veremez", async () => {
    const { driver, ride } = await finishedTrip();
    const outsider = await createUser();
    const res = await api(outsider).post("/api/reviews").send(review(ride.id, driver.id));
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "NOT_PARTICIPANT");
  });

  it("aynı kişi aynı yolculuk için iki kez puan veremez", async () => {
    const { driver, passenger, ride } = await finishedTrip();
    await api(passenger).post("/api/reviews").send(review(ride.id, driver.id));
    const again = await api(passenger).post("/api/reviews").send(review(ride.id, driver.id, { rating: 1 }));
    assert.equal(again.status, 409);
    assert.equal(again.body.code, "REVIEW_ALREADY_EXISTS");
  });

  it("kendini puanlamak, 1-5 dışı puan ve olmayan etiket reddedilir", async () => {
    const { driver, passenger, ride } = await finishedTrip();
    assert.equal((await api(passenger).post("/api/reviews").send(review(ride.id, passenger.id))).status, 400);
    assert.equal((await api(passenger).post("/api/reviews").send(review(ride.id, driver.id, { rating: 6 }))).status, 400);
    assert.equal((await api(passenger).post("/api/reviews").send(review(ride.id, driver.id, { rating: 0 }))).status, 400);
    assert.equal((await api(passenger).post("/api/reviews").send(review(ride.id, driver.id, { tags: ["uydurma"] }))).status, 400);
  });

  it("yolcu başka bir yolcuyu puanlayamaz (sadece sürücüyü)", async () => {
    const driver = await createUser();
    const p1 = await createUser();
    const p2 = await createUser();
    const ride = await createRide(driver, {}, 10);
    for (const p of [p1, p2]) {
      const booking = await requestSeat(p, ride);
      await api(driver).post(`/api/bookings/${booking.id}/approve`);
    }
    await api(driver).post(`/api/rides/${ride.id}/start`);
    await api(driver).post(`/api/rides/${ride.id}/finish`);

    const res = await api(p1).post("/api/reviews").send(review(ride.id, p2.id));
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "INVALID_REVIEW_TARGET");
  });

  it("'puanlamayı bekleyenler' listesi puan verilince boşalır", async () => {
    const { driver, passenger, ride } = await finishedTrip();
    const before = await api(passenger).get("/api/reviews/pending");
    assert.equal(before.body.pending.length, 1);
    assert.equal(before.body.pending[0].target_id, driver.id);

    await api(passenger).post("/api/reviews").send(review(ride.id, driver.id));
    const after = await api(passenger).get("/api/reviews/pending");
    assert.equal(after.body.pending.length, 0);
  });
});

describe("Güvenlik bildirimi", () => {
  it("yolculuk bitmeden (başlamadan ya da yoldayken) yolculuk bildirilemez", async () => {
    const { driver, passenger, ride } = await confirmedTrip();
    const body = { rideId: ride.id, reportedUserId: driver.id, reason: "unsafe_driving" };
    const before = await api(passenger).post("/api/flags").send(body);
    assert.equal(before.status, 409);
    assert.equal(before.body.code, "RIDE_NOT_FINISHED");

    await api(driver).post(`/api/rides/${ride.id}/start`);
    const during = await api(passenger).post("/api/flags").send(body);
    assert.equal(during.status, 409);
    assert.equal(during.body.code, "RIDE_NOT_FINISHED");
  });

  it("tamamlanan yolculuğun yolcusu sürücüyü bildirebilir; bildirim yönetici panelinde görünür", async () => {
    const { driver, passenger, ride } = await finishedTrip();
    const admin = await createUser({ role: "admin" });

    const res = await api(passenger).post("/api/flags")
      .send({ rideId: ride.id, reportedUserId: driver.id, reason: "unsafe_driving", description: "Çok hızlıydı" });
    assert.equal(res.status, 201);
    assert.equal(res.body.flag.status, "open");

    const list = await api(admin).get("/api/admin/flags?status=open");
    assert.ok(list.body.flags.some((f) => f.id === res.body.flag.id));
  });

  it("katılmadığı yolculuğu bildiremez", async () => {
    const { ride } = await finishedTrip();
    const outsider = await createUser();
    const res = await api(outsider).post("/api/flags").send({ rideId: ride.id, reason: "other" });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "NOT_PARTICIPANT");
  });

  it("aynı konuda açık bildirim varken ikincisi açılamaz", async () => {
    const reporter = await createUser();
    const target = await createUser();
    const body = { reportedUserId: target.id, reason: "fake_profile" };
    assert.equal((await api(reporter).post("/api/flags").send(body)).status, 201);
    const again = await api(reporter).post("/api/flags").send(body);
    assert.equal(again.status, 409);
    assert.equal(again.body.code, "FLAG_ALREADY_OPEN");
  });

  it("kendini bildirmek ve geçersiz sebep reddedilir", async () => {
    const user = await createUser();
    const other = await createUser();
    assert.equal((await api(user).post("/api/flags").send({ reportedUserId: user.id, reason: "inappropriate_profile" })).status, 400);
    assert.equal((await api(user).post("/api/flags").send({ reportedUserId: other.id, reason: "canim-istedi" })).status, 400);
  });

  it("profilden (yolculuk olmadan) sadece uygunsuz ya da sahte profil bildirilebilir", async () => {
    const reporter = await createUser();
    const target = await createUser();
    for (const reason of ["unsafe_driving", "no_show", "harassment", "other"]) {
      const res = await api(reporter).post("/api/flags").send({ reportedUserId: target.id, reason });
      assert.equal(res.status, 400, reason);
      assert.equal(res.body.code, "REASON_NEEDS_RIDE");
    }
    const inappropriate = await api(reporter).post("/api/flags").send({ reportedUserId: target.id, reason: "inappropriate_profile" });
    assert.equal(inappropriate.status, 201);

    const other = await createUser();
    const fake = await api(other).post("/api/flags").send({ reportedUserId: target.id, reason: "fake_profile" });
    assert.equal(fake.status, 201);
  });

  it("yolculuk üzerinden sadece o yolculuktaki biri bildirilebilir", async () => {
    const { passenger, ride } = await finishedTrip();
    const stranger = await createUser();
    const res = await api(passenger).post("/api/flags").send({ rideId: ride.id, reportedUserId: stranger.id, reason: "harassment" });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "NOT_IN_RIDE");
  });
});
