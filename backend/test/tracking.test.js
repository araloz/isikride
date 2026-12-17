// Canlı takip: konumu kim gönderebilir, kim görebilir.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { api, confirmedTrip, createRide, createUser, pool } from "./helpers.js";

const location = (user, rideId, point = { lat: 41.1, lng: 29.3 }) =>
  api(user).post(`/api/tracking/${rideId}/location`).send(point);

describe("Canlı takip", () => {
  it("sürücü yoldayken konum gönderir; onaylı yolcu ve yönetici görür", async () => {
    const { driver, passenger, ride } = await confirmedTrip();
    const admin = await createUser({ role: "admin" });
    await api(driver).post(`/api/rides/${ride.id}/start`);

    const sent = await location(driver, ride.id, { lat: 41.1, lng: 29.3, speedKmh: 60 });
    assert.equal(sent.status, 201, JSON.stringify(sent.body));

    for (const viewer of [driver, passenger, admin]) {
      const res = await api(viewer).get(`/api/tracking/${ride.id}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.ride.last_lat, 41.1);
      assert.equal(res.body.trail.length, 1);
    }
    assert.ok((await api(admin).get("/api/tracking/live")).body.rides.some((r) => r.id === ride.id));
  });

  it("yolculuğa katılmayan biri konumu göremez", async () => {
    const { driver, ride } = await confirmedTrip();
    await api(driver).post(`/api/rides/${ride.id}/start`);
    const outsider = await createUser();
    const res = await api(outsider).get(`/api/tracking/${ride.id}`);
    assert.equal(res.status, 403);
  });

  it("konumu sadece sürücü gönderebilir, yolcu gönderemez", async () => {
    const { driver, passenger, ride } = await confirmedTrip();
    await api(driver).post(`/api/rides/${ride.id}/start`);
    const res = await location(passenger, ride.id);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "NOT_RIDE_OWNER");
  });

  it("yola çıkmamış yolculuk için konum gönderilemez", async () => {
    const { driver, ride } = await confirmedTrip();
    const res = await location(driver, ride.id);
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "RIDE_NOT_IN_PROGRESS");
  });

  it("5 saniyeden sık konum gönderilemez; geçersiz konum reddedilir", async () => {
    const { driver, ride } = await confirmedTrip();
    await api(driver).post(`/api/rides/${ride.id}/start`);
    assert.equal((await location(driver, ride.id, { lat: 200, lng: 29 })).status, 400);
    assert.equal((await location(driver, ride.id)).status, 201);
    const tooFast = await location(driver, ride.id);
    assert.equal(tooFast.status, 429);
    assert.equal(tooFast.body.code, "LOCATION_TOO_FREQUENT");
  });

  it("araç rotadan uzaklaşınca 'rotadan saptı' uyarısı oluşur", async () => {
    const { driver, ride } = await confirmedTrip();
    await api(driver).post(`/api/rides/${ride.id}/start`);
    await location(driver, ride.id, { lat: 41.17, lng: 29.6 });     // rotanın başında
    await pool.query("UPDATE rides SET last_location_at = now() - interval '10 seconds' WHERE id = $1", [ride.id]);
    await location(driver, ride.id, { lat: 41.6, lng: 28.2 });       // rotadan çok uzak

    const res = await api(driver).get(`/api/tracking/${ride.id}`);
    assert.equal(res.body.ride.off_route, true);
    const log = await pool.query("SELECT 1 FROM audit_logs WHERE action_type = 'ride.off_route' AND details->>'rideId' = $1", [ride.id]);
    assert.equal(log.rowCount, 1);
  });
});

describe("Planlanan yol rotası (yolculuk başlamadan)", () => {
  it("ilanın rotası herkese açık; ilk istekte hesaplanıp kaydedilir", async () => {
    const driver = await createUser();
    const stranger = await createUser();
    const ride = await createRide(driver, {
      stops: [{ name: "Ümraniye", lat: 41.0256, lng: 29.0963 }],
    });

    const res = await api(stranger).get(`/api/rides/${ride.id}/route`);
    assert.equal(res.status, 200);
    // Testte OSRM'e ulaşılamıyor → yedek tahmin: kalkış, durak, varış ([lng, lat] sırasıyla).
    assert.equal(res.body.route.source, "estimate");
    assert.deepEqual(res.body.route.geometry, [[29.6046, 41.1754], [29.0963, 41.0256], [29.0291, 40.9903]]);
    assert.ok(res.body.route.distanceM > 0 && res.body.route.durationS > 0);

    const saved = await pool.query("SELECT route_geometry, route_source FROM rides WHERE id = $1", [ride.id]);
    assert.equal(saved.rows[0].route_source, "estimate");
    assert.equal(saved.rows[0].route_geometry.length, 3);

    // Rota canlı konum içermez.
    assert.equal(res.body.route.last_lat, undefined);
    assert.equal((await api(stranger).get("/api/rides/00000000-0000-0000-0000-000000000000/route")).status, 404);
  });

  it("ilan verirken önizleme rotası: 2–7 geçerli nokta", async () => {
    const user = await createUser();
    const ok = await api(user).post("/api/rides/route-preview")
      .send({ points: [{ lat: 41.1754, lng: 29.6046 }, { lat: 40.9903, lng: 29.0291 }] });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.route.geometry.length, 2);

    for (const points of [[{ lat: 41, lng: 29 }], [{ lat: 95, lng: 29 }, { lat: 41, lng: 29 }], "x", Array(8).fill({ lat: 41, lng: 29 })]) {
      assert.equal((await api(user).post("/api/rides/route-preview").send({ points })).status, 400, JSON.stringify(points).slice(0, 40));
    }
  });
});
