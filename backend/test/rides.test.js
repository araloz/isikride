// Yolculuk ilanı: oluşturma, arama, detay gizliliği, başlat / bitir / iptal.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { api, createRide, createUser, getRide, requestSeat, rideBody } from "./helpers.js";

describe("İlan oluşturma", () => {
  it("doğrulanmış öğrenci ilan verebilir; boş koltuk = toplam koltuk", async () => {
    const driver = await createUser();
    const res = await api(driver).post("/api/rides").send(rideBody({ totalSeats: 3 }));
    assert.equal(res.status, 201);
    assert.equal(res.body.ride.status, "active");
    assert.equal(res.body.ride.available_seats, 3);
    assert.equal(res.body.ride.driver_id, driver.id);
  });

  it("e-postası doğrulanmamış öğrenci ilan veremez", async () => {
    const driver = await createUser({ verified: false });
    const res = await api(driver).post("/api/rides").send(rideBody());
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "EMAIL_NOT_VERIFIED");
  });

  it("geçmiş tarihli, 0 ya da 8 koltuklu, koordinatı bozuk ilan reddedilir", async () => {
    const driver = await createUser();
    const cases = [
      rideBody({}, -60),
      rideBody({ totalSeats: 0 }),
      rideBody({ totalSeats: 8 }),
      rideBody({ originLat: 200 }),
      rideBody({ destinationName: "" }),
    ];
    for (const body of cases) {
      const res = await api(driver).post("/api/rides").send(body);
      assert.equal(res.status, 400, `reddedilmeliydi: ${JSON.stringify(body)}`);
    }
  });

  it("giriş yapmadan ilan verilemez", async () => {
    const res = await api().post("/api/rides").send(rideBody());
    assert.equal(res.status, 401);
  });
});

describe("Arama ve detay", () => {
  it("arama yaklaşan ilanları getirir; iptal edilenler ve yoldakiler çıkmaz", async () => {
    const driver = await createUser();
    const searcher = await createUser();
    const open = await createRide(driver);
    const cancelled = await createRide(driver);
    await api(driver).post(`/api/rides/${cancelled.id}/cancel`);
    const started = await createRide(driver, {}, 10);
    await api(driver).post(`/api/rides/${started.id}/start`);

    const res = await api(searcher).get("/api/rides?limit=50");
    assert.equal(res.status, 200);
    const ids = res.body.rides.map((r) => r.id);
    assert.ok(ids.includes(open.id), "açık ilan listede olmalı");
    assert.ok(!ids.includes(cancelled.id), "iptal edilen ilan listede olmamalı");
    assert.ok(!ids.includes(started.id), "yola çıkmış ilan listede olmamalı");
  });

  it("konuma göre arama: yakındaki ilan çıkar, uzaktaki çıkmaz", async () => {
    const driver = await createUser();
    const searcher = await createUser();
    const nearby = await createRide(driver); // Şile → Kadıköy
    const far = await createRide(driver, { originName: "Ankara", originLat: 39.93, originLng: 32.85 });

    const res = await api(searcher).get("/api/rides?fromLat=41.175&fromLng=29.604&radiusKm=5&limit=50");
    assert.equal(res.status, 200);
    const ids = res.body.rides.map((r) => r.id);
    assert.ok(ids.includes(nearby.id));
    assert.ok(!ids.includes(far.id));
  });

  it("koltuk sayısı filtresi: istenenden az boş koltuğu olan ilan çıkmaz", async () => {
    const driver = await createUser();
    const searcher = await createUser();
    const small = await createRide(driver, { totalSeats: 1 });
    const big = await createRide(driver, { totalSeats: 4 });

    const res = await api(searcher).get("/api/rides?seats=3&limit=50");
    const ids = res.body.rides.map((r) => r.id);
    assert.ok(ids.includes(big.id));
    assert.ok(!ids.includes(small.id));
  });

  it("plaka sadece sürücüye ve onaylı yolcuya görünür, yabancıya görünmez", async () => {
    const driver = await createUser();
    await api(driver).patch("/api/auth/me").send({ carPlate: "34 ABC 123" });
    const passenger = await createUser();
    const stranger = await createUser();
    const ride = await createRide(driver);
    const booking = await requestSeat(passenger, ride);
    await api(driver).post(`/api/bookings/${booking.id}/approve`);

    const asStranger = await api(stranger).get(`/api/rides/${ride.id}`);
    assert.equal(asStranger.status, 200);
    assert.equal(asStranger.body.ride.driver_car_plate, null);
    assert.equal(asStranger.body.ride.can_track, false);

    const asPassenger = await api(passenger).get(`/api/rides/${ride.id}`);
    assert.equal(asPassenger.body.ride.driver_car_plate, "34 ABC 123");
    assert.equal(asPassenger.body.ride.can_track, true);
  });

  it("olmayan ilan 404 döner", async () => {
    const user = await createUser();
    const res = await api(user).get("/api/rides/00000000-0000-0000-0000-000000000000");
    assert.equal(res.status, 404);
  });
});

describe("Yolculuk seçenekleri", () => {
  it("ilan seçeneklerle kaydedilir; detayda ve aramada görünür", async () => {
    const driver = await createUser();
    const ride = await createRide(driver, { options: ["music", "no_smoking", "large_items", "music"] });
    // Tekrar edilen bir kez kaydedilir, sıra sabit listedeki gibidir.
    assert.deepEqual(ride.options, ["large_items", "no_smoking", "music"]);

    const detail = await api(driver).get(`/api/rides/${ride.id}`);
    assert.deepEqual(detail.body.ride.options, ["large_items", "no_smoking", "music"]);

    const plain = await createRide(driver);
    assert.deepEqual(plain.options, [], "seçenek verilmezse boş liste");
  });

  it("bilinmeyen ya da çelişen seçenekler reddedilir", async () => {
    const driver = await createUser();
    const conflicts = [
      ["no_luggage", "small_bag_only"], ["no_luggage", "large_items"], ["small_bag_only", "large_items"],
      ["chatty", "quiet"],
    ];
    for (const options of [["jakuzi"], ...conflicts, "music"]) {
      const res = await api(driver).post("/api/rides").send(rideBody({ options }));
      assert.equal(res.status, 400, JSON.stringify(options));
    }
  });

  it("aramada seçenek filtresi: istenen seçeneklerin hepsi olan ilanlar gelir", async () => {
    const driver = await createUser();
    const searcher = await createUser();
    const both = await createRide(driver, { options: ["large_items", "no_smoking"] });
    const onlyLuggage = await createRide(driver, { options: ["large_items"] });
    const none = await createRide(driver);

    const res = await api(searcher).get("/api/rides?options=large_items,no_smoking");
    assert.equal(res.status, 200);
    const ids = res.body.rides.map((r) => r.id);
    assert.ok(ids.includes(both.id));
    assert.ok(!ids.includes(onlyLuggage.id));
    assert.ok(!ids.includes(none.id));
    assert.ok(res.body.rides.every((r) => r.options.includes("large_items") && r.options.includes("no_smoking")));

    const one = await api(searcher).get("/api/rides?options=large_items");
    const oneIds = one.body.rides.map((r) => r.id);
    assert.ok(oneIds.includes(both.id) && oneIds.includes(onlyLuggage.id) && !oneIds.includes(none.id));

    assert.equal((await api(searcher).get("/api/rides?options=jakuzi")).status, 400);
  });
});

describe("Başlat / bitir / iptal", () => {
  it("ilanı sadece sahibi başlatabilir, bitirebilir ve iptal edebilir", async () => {
    const driver = await createUser();
    const other = await createUser();
    const ride = await createRide(driver, {}, 10);
    for (const action of ["start", "finish", "cancel"]) {
      const res = await api(other).post(`/api/rides/${ride.id}/${action}`);
      assert.equal(res.status, 403, action);
      assert.equal(res.body.code, "NOT_RIDE_OWNER");
    }
  });

  it("kalkışa 30 dakikadan fazla varken yolculuk başlatılamaz", async () => {
    const driver = await createUser();
    const ride = await createRide(driver, {}, 120);
    const res = await api(driver).post(`/api/rides/${ride.id}/start`);
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "RIDE_START_TOO_EARLY");
  });

  it("doğru sıra: aktif → yolda → tamamlandı; başlamadan bitirilemez", async () => {
    const driver = await createUser();
    const ride = await createRide(driver, {}, 10);

    const finishEarly = await api(driver).post(`/api/rides/${ride.id}/finish`);
    assert.equal(finishEarly.status, 409);

    assert.equal((await api(driver).post(`/api/rides/${ride.id}/start`)).status, 200);
    assert.equal((await getRide(ride.id)).status, "in_progress");

    assert.equal((await api(driver).post(`/api/rides/${ride.id}/finish`)).status, 200);
    const done = await getRide(ride.id);
    assert.equal(done.status, "done");
    assert.ok(done.finished_at, "bitiş zamanı kaydedilmeli");

    const cancelAfter = await api(driver).post(`/api/rides/${ride.id}/cancel`);
    assert.equal(cancelAfter.status, 409);
  });

  it("yolculuk başlayınca cevap bekleyen istekler otomatik reddedilir", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, {}, 10);
    const booking = await requestSeat(passenger, ride);

    const res = await api(driver).post(`/api/rides/${ride.id}/start`);
    assert.equal(res.body.affectedBookings, 1);
    const mine = await api(passenger).get("/api/bookings/mine");
    assert.equal(mine.body.bookings.find((b) => b.id === booking.id).status, "rejected");
  });

  it("ilan iptal edilince bekleyen ve onaylı bütün istekler de iptal olur", async () => {
    const driver = await createUser();
    const p1 = await createUser();
    const p2 = await createUser();
    const ride = await createRide(driver);
    const confirmed = await requestSeat(p1, ride);
    await api(driver).post(`/api/bookings/${confirmed.id}/approve`);
    await requestSeat(p2, ride);

    const res = await api(driver).post(`/api/rides/${ride.id}/cancel`);
    assert.equal(res.status, 200);
    assert.equal(res.body.affectedBookings, 2);
    const statuses = (await api(p1).get("/api/bookings/mine")).body.bookings.map((b) => b.status);
    assert.deepEqual(statuses, ["ride_cancelled"]);
  });
});
