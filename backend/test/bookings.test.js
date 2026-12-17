// Koltuk isteği: uygulamanın kalbi. İstek → onay/red → iptal → zaman aşımı; koltuk sayıları.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { api, createRide, createUser, getRide, pool, requestSeat } from "./helpers.js";
import { sweepExpiredBookings } from "../workers/timeoutWorker.js";

describe("Koltuk isteği gönderme", () => {
  it("yolcu istek atınca koltuk ayrılır, istek 'bekliyor' olur ve 30 dk içinde cevap beklenir", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { totalSeats: 3 });

    const res = await api(passenger).post("/api/bookings").send({ rideId: ride.id, seats: 2, pickupPoint: "Metro çıkışı" });
    assert.equal(res.status, 201);
    assert.equal(res.body.booking.status, "pending");
    assert.equal(res.body.booking.pickup_point, "Metro çıkışı");
    assert.equal((await getRide(ride.id)).available_seats, 1);

    const minutesLeft = (new Date(res.body.booking.expires_at) - Date.now()) / 60000;
    assert.ok(minutesLeft > 29 && minutesLeft <= 30, `yaklaşık 30 dk olmalı, ${minutesLeft.toFixed(1)} dk`);
  });

  it("kalkışa 30 dakikadan az varsa cevap süresi kalkış saatinde biter", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, {}, 5);
    const booking = await requestSeat(passenger, ride);
    assert.equal(new Date(booking.expires_at).getTime(), new Date(ride.departure_time).getTime());
  });

  it("sürücü kendi ilanına istek atamaz", async () => {
    const driver = await createUser();
    const ride = await createRide(driver);
    const res = await api(driver).post("/api/bookings").send({ rideId: ride.id });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "OWN_RIDE");
  });

  it("boş koltuktan fazlası istenemez", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { totalSeats: 2 });
    const res = await api(passenger).post("/api/bookings").send({ rideId: ride.id, seats: 3 });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "SEATS_UNAVAILABLE");
  });

  it("aynı yolculuğa ikinci kez istek atılamaz", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver);
    await requestSeat(passenger, ride);
    const res = await api(passenger).post("/api/bookings").send({ rideId: ride.id });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "BOOKING_ALREADY_EXISTS");
  });

  it("iptal edilmiş ilana istek atılamaz", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver);
    await api(driver).post(`/api/rides/${ride.id}/cancel`);
    const res = await api(passenger).post("/api/bookings").send({ rideId: ride.id });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "RIDE_NOT_BOOKABLE");
  });

  it("e-postası doğrulanmamış öğrenci istek atamaz", async () => {
    const driver = await createUser();
    const passenger = await createUser({ verified: false });
    const ride = await createRide(driver);
    const res = await api(passenger).post("/api/bookings").send({ rideId: ride.id });
    assert.equal(res.status, 403);
  });

  it("son koltuk dolunca ilan 'dolu' olur; biri vazgeçince tekrar açılır", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { totalSeats: 1 });
    const booking = await requestSeat(passenger, ride);
    assert.equal((await getRide(ride.id)).status, "full");

    const late = await createUser();
    const res = await api(late).post("/api/bookings").send({ rideId: ride.id });
    assert.equal(res.status, 409, "dolu ilana istek atılamamalı");

    await api(passenger).post(`/api/bookings/${booking.id}/cancel`);
    const after = await getRide(ride.id);
    assert.equal(after.status, "active");
    assert.equal(after.available_seats, 1);
  });

  it("aynı anda gelen iki istek son koltuğu ikisine birden veremez", async () => {
    const driver = await createUser();
    const a = await createUser();
    const b = await createUser();
    const ride = await createRide(driver, { totalSeats: 1 });

    const results = await Promise.all([
      api(a).post("/api/bookings").send({ rideId: ride.id }),
      api(b).post("/api/bookings").send({ rideId: ride.id }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409]);
    assert.equal((await getRide(ride.id)).available_seats, 0);
  });
});

describe("Ücretli ilana koltuk isteği", () => {
  it("yolcu elden ödemeyi onaylamadan istek gönderemez", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { costType: "paid" });

    for (const costAcknowledged of [undefined, false, "true"]) {
      const res = await api(passenger).post("/api/bookings").send({ rideId: ride.id, seats: 1, costAcknowledged });
      assert.equal(res.status, 400, String(costAcknowledged));
      assert.equal(res.body.code, "COST_NOT_ACKNOWLEDGED");
    }
    assert.equal((await getRide(ride.id)).available_seats, 3); // koltuk ayrılmadı

    const ok = await api(passenger).post("/api/bookings").send({ rideId: ride.id, seats: 1, costAcknowledged: true });
    assert.equal(ok.status, 201);
  });

  it("ücretsiz ilanda onay gerekmez", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { costType: "free" });
    const res = await api(passenger).post("/api/bookings").send({ rideId: ride.id, seats: 1 });
    assert.equal(res.status, 201);
  });
});

describe("Sürücünün cevabı", () => {
  it("sürücü onaylar: istek 'onaylandı' olur, koltuk ayrılı kalır", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { totalSeats: 2 });
    const booking = await requestSeat(passenger, ride);

    const res = await api(driver).post(`/api/bookings/${booking.id}/approve`);
    assert.equal(res.status, 200);
    assert.equal(res.body.booking.status, "confirmed");
    assert.equal((await getRide(ride.id)).available_seats, 1);
  });

  it("sürücü reddeder: koltuk geri gelir", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { totalSeats: 2 });
    const booking = await requestSeat(passenger, ride);

    const res = await api(driver).post(`/api/bookings/${booking.id}/reject`);
    assert.equal(res.body.booking.status, "rejected");
    assert.equal((await getRide(ride.id)).available_seats, 2);
  });

  it("başkasının ilanındaki isteği onaylamak / reddetmek yasak", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const intruder = await createUser();
    const ride = await createRide(driver);
    const booking = await requestSeat(passenger, ride);

    for (const action of ["approve", "reject"]) {
      const res = await api(intruder).post(`/api/bookings/${booking.id}/${action}`);
      assert.equal(res.status, 403);
    }
    // Yolcu da kendi isteğini onaylayamaz.
    assert.equal((await api(passenger).post(`/api/bookings/${booking.id}/approve`)).status, 403);
  });

  it("sonuçlanmış istek ikinci kez cevaplanamaz", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver);
    const booking = await requestSeat(passenger, ride);
    await api(driver).post(`/api/bookings/${booking.id}/approve`);
    const res = await api(driver).post(`/api/bookings/${booking.id}/reject`);
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "BOOKING_NOT_PENDING");
  });
});

describe("Yolcunun vazgeçmesi", () => {
  it("yolcu onaylanmış isteğini de iptal edebilir; koltuk geri gelir", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { totalSeats: 2 });
    const booking = await requestSeat(passenger, ride);
    await api(driver).post(`/api/bookings/${booking.id}/approve`);

    const res = await api(passenger).post(`/api/bookings/${booking.id}/cancel`);
    assert.equal(res.status, 200);
    assert.equal(res.body.booking.status, "cancelled_by_user");
    assert.equal((await getRide(ride.id)).available_seats, 2);
  });

  it("başkasının isteğini iptal etmek yasak (sürücü bile)", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver);
    const booking = await requestSeat(passenger, ride);
    const res = await api(driver).post(`/api/bookings/${booking.id}/cancel`);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "NOT_BOOKING_OWNER");
  });

  it("vazgeçtikten sonra aynı yolculuğa yeniden istek atılabilir", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver);
    const booking = await requestSeat(passenger, ride);
    await api(passenger).post(`/api/bookings/${booking.id}/cancel`);
    const again = await api(passenger).post("/api/bookings").send({ rideId: ride.id });
    assert.equal(again.status, 201);
  });
});

describe("Zaman aşımı (30 dk içinde cevap verilmezse)", () => {
  it("süresi dolan istek otomatik iptal olur ve koltuk geri gelir", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver, { totalSeats: 1 });
    const booking = await requestSeat(passenger, ride);
    assert.equal((await getRide(ride.id)).status, "full");

    // 30 dakika geçmiş gibi yap.
    await pool.query("UPDATE bookings SET expires_at = now() - interval '1 second' WHERE id = $1", [booking.id]);

    // Süresi dolduktan sonra sürücü artık onaylayamaz.
    const late = await api(driver).post(`/api/bookings/${booking.id}/approve`);
    assert.equal(late.status, 409);
    assert.equal(late.body.code, "BOOKING_EXPIRED");

    await sweepExpiredBookings();

    const status = (await pool.query("SELECT status FROM bookings WHERE id = $1", [booking.id])).rows[0].status;
    assert.equal(status, "timeout_cancelled");
    const after = await getRide(ride.id);
    assert.equal(after.available_seats, 1);
    assert.equal(after.status, "active");
  });

  it("süresi dolmamış ve onaylanmış istekler dokunulmadan kalır", async () => {
    const driver = await createUser();
    const p1 = await createUser();
    const p2 = await createUser();
    const ride = await createRide(driver);
    const pending = await requestSeat(p1, ride);
    const confirmed = await requestSeat(p2, ride);
    await api(driver).post(`/api/bookings/${confirmed.id}/approve`);

    await sweepExpiredBookings();

    const rows = await pool.query("SELECT id, status FROM bookings WHERE id = ANY($1)", [[pending.id, confirmed.id]]);
    const byId = Object.fromEntries(rows.rows.map((r) => [r.id, r.status]));
    assert.equal(byId[pending.id], "pending");
    assert.equal(byId[confirmed.id], "confirmed");
  });
});
