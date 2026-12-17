// Yolculuk ilanı: oluşturma, arama, detay gizliliği, başlat / bitir / iptal.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { api, confirmedTrip, createRide, createUser, getRide, pool, requestSeat, rideBody } from "./helpers.js";
import { sweepUnstartedRides } from "../workers/timeoutWorker.js";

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
    const started = await createRide(driver, {}, 5);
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

describe("Ücret durumu (ücretsiz / ücretli)", () => {
  it("ilan verirken seçilmesi zorunlu; sadece free ya da paid", async () => {
    const driver = await createUser();
    for (const costType of [undefined, "", "cheap", 50]) {
      const res = await api(driver).post("/api/rides").send(rideBody({ costType }));
      assert.equal(res.status, 400, String(costType));
    }
    const paid = await createRide(driver, { costType: "paid" });
    assert.equal(paid.cost_type, "paid");
    assert.equal((await getRide(paid.id)).cost_type, "paid");
  });

  it("listede, sürücünün ilanlarında ve yolcunun isteklerinde görünür; cost ile filtrelenir", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const paid = await createRide(driver, { costType: "paid" });
    const free = await createRide(driver, { costType: "free" });
    await requestSeat(passenger, paid);

    const onlyPaid = await api(passenger).get("/api/rides?cost=paid&limit=50");
    assert.ok(onlyPaid.body.rides.some((r) => r.id === paid.id));
    assert.ok(onlyPaid.body.rides.every((r) => r.cost_type === "paid"));
    const onlyFree = await api(passenger).get("/api/rides?cost=free&limit=50");
    assert.ok(onlyFree.body.rides.some((r) => r.id === free.id));
    assert.ok(!onlyFree.body.rides.some((r) => r.id === paid.id));
    assert.equal((await api(passenger).get("/api/rides?cost=bedava")).status, 400);

    const mine = await api(driver).get("/api/rides/mine");
    assert.equal(mine.body.rides.find((r) => r.id === paid.id).cost_type, "paid");
    const myBookings = await api(passenger).get("/api/bookings/mine");
    assert.equal(myBookings.body.bookings[0].cost_type, "paid");
  });
});

describe("Başlat / bitir / iptal", () => {
  it("ilanı sadece sahibi başlatabilir, bitirebilir ve iptal edebilir", async () => {
    const driver = await createUser();
    const other = await createUser();
    const ride = await createRide(driver, {}, 5);
    for (const action of ["start", "finish", "cancel"]) {
      const res = await api(other).post(`/api/rides/${ride.id}/${action}`);
      assert.equal(res.status, 403, action);
      assert.equal(res.body.code, "NOT_RIDE_OWNER");
    }
  });

  it("kalkışa 10 dakikadan fazla varken yolculuk başlatılamaz", async () => {
    const driver = await createUser();
    for (const minutes of [120, 20]) {
      const ride = await createRide(driver, {}, minutes);
      const res = await api(driver).post(`/api/rides/${ride.id}/start`);
      assert.equal(res.status, 409, `${minutes} dk kala`);
      assert.equal(res.body.code, "RIDE_START_TOO_EARLY");
    }
    const soon = await createRide(driver, {}, 8);
    assert.equal((await api(driver).post(`/api/rides/${soon.id}/start`)).status, 200, "8 dk kala başlatılabilmeli");
  });

  it("kalkıştan 10 dakikadan fazla geçtiyse yolculuk başlatılamaz; 10 dakika içindeyse başlatılabilir", async () => {
    const driver = await createUser();
    // API geçmiş tarihli ilan kabul etmediği için kalkış saatini veritabanında geriye alıyoruz.
    const late = await createRide(driver, {}, 5);
    await pool.query("UPDATE rides SET departure_time = now() - interval '15 minutes' WHERE id = $1", [late.id]);
    const res = await api(driver).post(`/api/rides/${late.id}/start`);
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "RIDE_START_TOO_LATE");
    assert.equal((await getRide(late.id)).status, "active", "durum değişmemeli");

    const slightlyLate = await createRide(driver, {}, 5);
    await pool.query("UPDATE rides SET departure_time = now() - interval '5 minutes' WHERE id = $1", [slightlyLate.id]);
    assert.equal((await api(driver).post(`/api/rides/${slightlyLate.id}/start`)).status, 200, "5 dk gecikmeyle başlatılabilmeli");
  });

  it("doğru sıra: aktif → yolda → tamamlandı; başlamadan bitirilemez", async () => {
    const driver = await createUser();
    const ride = await createRide(driver, {}, 5);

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
    const ride = await createRide(driver, {}, 5);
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

describe("Başlatılmayan ilan (kalkıştan 10 dk sonra)", () => {
  // API geçmiş tarihli ilan kabul etmediği için kalkış saatini veritabanında geriye alıyoruz.
  const moveDeparture = (rideId, minutesAgo) =>
    pool.query("UPDATE rides SET departure_time = now() - make_interval(mins => $2) WHERE id = $1", [rideId, minutesAgo]);

  it("onaylı yolcusu varsa: otomatik iptal edilir, istekler düşer, sürücüye 0 yıldız ceza yazılır", async () => {
    const { driver, passenger, ride, booking } = await confirmedTrip();
    const waiting = await createUser();
    const pending = await requestSeat(waiting, ride);
    await moveDeparture(ride.id, 11);

    await sweepUnstartedRides();

    const after = await getRide(ride.id);
    assert.equal(after.status, "cancelled");
    assert.ok(after.cancelled_at);
    const statuses = await pool.query("SELECT id, status FROM bookings WHERE ride_id = $1", [ride.id]);
    for (const row of statuses.rows) assert.equal(row.status, "ride_cancelled", row.id);
    assert.ok([booking.id, pending.id].every((id) => statuses.rows.some((r) => r.id === id)));

    const penalty = await pool.query("SELECT * FROM reviews WHERE ride_id = $1 AND target_id = $2", [ride.id, driver.id]);
    assert.equal(penalty.rowCount, 1);
    assert.equal(penalty.rows[0].rating_score, 0);
    assert.equal(penalty.rows[0].is_penalty, true);
    assert.equal(penalty.rows[0].author_id, null);

    const log = await pool.query("SELECT 1 FROM audit_logs WHERE action_type = 'ride.auto_cancelled' AND details->>'rideId' = $1", [ride.id]);
    assert.equal(log.rowCount, 1);

    // Yolcu profilde cezayı görür; yazar adı yok, sistem cezası olarak işaretli.
    const profile = await api(passenger).get(`/api/users/${driver.id}`);
    assert.equal(profile.status, 200);
    const shown = profile.body.user.recent_reviews.find((r) => r.is_penalty);
    assert.ok(shown, "ceza profilde görünmeli");
    assert.equal(shown.rating_score, 0);
    assert.equal(shown.author_name, null);

    // İkinci tur aynı ilana ikinci ceza yazmaz.
    await sweepUnstartedRides();
    const again = await pool.query("SELECT count(*)::int AS n FROM reviews WHERE ride_id = $1 AND is_penalty", [ride.id]);
    assert.equal(again.rows[0].n, 1);
  });

  it("ceza sürücünün ortalama puanını düşürür (5 ve 0 → 2.5)", async () => {
    const { driver, passenger, ride } = await confirmedTrip();
    await api(driver).post(`/api/rides/${ride.id}/start`);
    await api(driver).post(`/api/rides/${ride.id}/finish`);
    assert.equal((await api(passenger).post("/api/reviews").send({ rideId: ride.id, targetId: driver.id, rating: 5 })).status, 201);

    const missed = await createRide(driver, {}, 5);
    const other = await createUser();
    const otherBooking = await requestSeat(other, missed);
    await api(driver).post(`/api/bookings/${otherBooking.id}/approve`);
    await moveDeparture(missed.id, 11);
    await sweepUnstartedRides();

    const user = await pool.query("SELECT avg_rating FROM users WHERE id = $1", [driver.id]);
    assert.equal(Number(user.rows[0].avg_rating), 2.5);
  });

  it("kalkıştan 10 dakika geçmemişse ya da yolculuk başlamışsa dokunulmaz", async () => {
    const driver = await createUser();
    const stillOk = await createRide(driver, {}, 5);
    await moveDeparture(stillOk.id, 5);
    const { driver: d2, ride: started } = await confirmedTrip();
    await api(d2).post(`/api/rides/${started.id}/start`);
    await moveDeparture(started.id, 30);

    await sweepUnstartedRides();

    assert.equal((await getRide(stillOk.id)).status, "active");
    assert.equal((await getRide(started.id)).status, "in_progress");
    const penalties = await pool.query("SELECT 1 FROM reviews WHERE target_id IN ($1, $2) AND is_penalty", [driver.id, d2.id]);
    assert.equal(penalties.rowCount, 0);
  });

  it("onaylı yolcusu yoksa (boş ya da sadece bekleyen istek): iptal edilir ama ceza verilmez", async () => {
    const driver = await createUser();
    const empty = await createRide(driver, {}, 5);
    const onlyPending = await createRide(driver, {}, 5);
    const waiting = await createUser();
    const pending = await requestSeat(waiting, onlyPending);
    await moveDeparture(empty.id, 11);
    await moveDeparture(onlyPending.id, 11);

    await sweepUnstartedRides();

    assert.equal((await getRide(empty.id)).status, "cancelled");
    assert.equal((await getRide(onlyPending.id)).status, "cancelled");
    const booking = await pool.query("SELECT status FROM bookings WHERE id = $1", [pending.id]);
    assert.equal(booking.rows[0].status, "ride_cancelled");
    const penalties = await pool.query("SELECT 1 FROM reviews WHERE target_id = $1 AND is_penalty", [driver.id]);
    assert.equal(penalties.rowCount, 0, "yolcusuz ilan için ceza olmamalı");
    const user = await pool.query("SELECT avg_rating FROM users WHERE id = $1", [driver.id]);
    assert.equal(user.rows[0].avg_rating, null, "puanı değişmemeli");
  });

  it("puanlamada 0 yıldız verilemez (0 sadece sistem cezası)", async () => {
    const { driver, passenger, ride } = await confirmedTrip();
    await api(driver).post(`/api/rides/${ride.id}/start`);
    await api(driver).post(`/api/rides/${ride.id}/finish`);
    const res = await api(passenger).post("/api/reviews").send({ rideId: ride.id, targetId: driver.id, rating: 0 });
    assert.equal(res.status, 400);
  });
});
