// Yönetici paneli: yetki, askıya alma, bildirim kapatma, özet sayıları.
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { api, clearDatabase, confirmedTrip, createRide, createUser, PASSWORD, pool, requestSeat } from "./helpers.js";

describe("Yönetici yetkisi", () => {
  it("normal öğrenci yönetici adreslerine giremez", async () => {
    const student = await createUser();
    for (const url of ["/api/admin/stats", "/api/admin/users", "/api/admin/flags", "/api/admin/rides", "/api/admin/bookings", "/api/admin/audit-logs", "/api/tracking/live"]) {
      const res = await api(student).get(url);
      assert.equal(res.status, 403, url);
    }
  });

  it("rolü yönetici yapılan kişi yeniden giriş yapmadan panele girer", async () => {
    const user = await createUser();
    assert.equal((await api(user).get("/api/admin/stats")).status, 403);
    await pool.query("UPDATE users SET role = 'admin' WHERE id = $1", [user.id]);
    assert.equal((await api(user).get("/api/admin/stats")).status, 200);
  });
});

describe("Askıya alma", () => {
  it("askıya alınan giriş yapamaz; askı kalkınca yapabilir; işlem kayda geçer", async () => {
    const admin = await createUser({ role: "admin" });
    const user = await createUser();

    const noReason = await api(admin).post(`/api/admin/users/${user.id}/suspend`).send({});
    assert.equal(noReason.status, 400, "sebep zorunlu olmalı");

    assert.equal((await api(admin).post(`/api/admin/users/${user.id}/suspend`).send({ reason: "Test" })).status, 200);
    const blocked = await api().post("/api/auth/login").send({ email: user.email, password: PASSWORD });
    assert.equal(blocked.status, 403);

    assert.equal((await api(admin).post(`/api/admin/users/${user.id}/unsuspend`)).status, 200);
    const allowed = await api().post("/api/auth/login").send({ email: user.email, password: PASSWORD });
    assert.equal(allowed.status, 200);

    const logs = await api(admin).get("/api/admin/audit-logs?action=user.");
    const actions = logs.body.logs.map((l) => l.action_type);
    assert.ok(actions.includes("user.suspended"));
    assert.ok(actions.includes("user.unsuspended"));
  });

  it("yönetici başka bir yöneticiyi ve kendini askıya alamaz", async () => {
    const admin = await createUser({ role: "admin" });
    const otherAdmin = await createUser({ role: "admin" });
    const res = await api(admin).post(`/api/admin/users/${otherAdmin.id}/suspend`).send({ reason: "Deneme" });
    assert.equal(res.status, 403);
    assert.equal(res.body.code, "CANNOT_MANAGE_ADMIN");

    const self = await api(admin).post(`/api/admin/users/${admin.id}/suspend`).send({ reason: "Deneme" });
    assert.equal(self.status, 400);
    assert.equal(self.body.code, "CANNOT_TARGET_SELF");
  });
});

describe("Bildirim kapatma", () => {
  it("açık bildirim 'çözüldü' yapılır; ikinci kez kapatılamaz", async () => {
    const admin = await createUser({ role: "admin" });
    const reporter = await createUser();
    const target = await createUser();
    const flag = (await api(reporter).post("/api/flags").send({ reportedUserId: target.id, reason: "inappropriate_profile" })).body.flag;

    const res = await api(admin).post(`/api/admin/flags/${flag.id}/resolve`).send({ note: "Uyarıldı" });
    assert.equal(res.status, 200);
    assert.equal(res.body.flag.status, "resolved");
    assert.equal(res.body.flag.admin_note, "Uyarıldı");

    // Gövdesiz istek (not yok) de sunucuyu çökertmemeli.
    const again = await api(admin).post(`/api/admin/flags/${flag.id}/dismiss`);
    assert.equal(again.status, 409);
    assert.equal(again.body.code, "FLAG_ALREADY_CLOSED");
  });
});

describe("Özet sayıları ve listeler", () => {
  let admin;
  let stats;

  before(async () => {
    await clearDatabase();
    admin = await createUser({ role: "admin" });
    const driver = await createUser();
    const p1 = await createUser();
    const p2 = await createUser();
    await createUser({ suspended: true });

    const upcoming = await createRide(driver);              // yaklaşan, 1 bekleyen istek
    await requestSeat(p1, upcoming);
    await createRide(driver);                               // yaklaşan, isteksiz
    const cancelled = await createRide(driver);
    await api(driver).post(`/api/rides/${cancelled.id}/cancel`);
    const trip = await confirmedTrip();                     // +2 öğrenci, sonra yola çıkıyor
    await api(trip.driver).post(`/api/rides/${trip.ride.id}/start`);
    const done = await createRide(driver, {}, 10);
    await requestSeat(p2, done);                            // başlarken otomatik reddedilir
    await api(driver).post(`/api/rides/${done.id}/start`);
    await api(driver).post(`/api/rides/${done.id}/finish`);
    await api(p1).post("/api/flags").send({ reportedUserId: driver.id, reason: "inappropriate_profile" });

    stats = (await api(admin).get("/api/admin/stats")).body.stats;
  });

  it("sayılar beklenen değerlerde", () => {
    assert.deepEqual(
      {
        students: stats.students,
        admins: stats.admins,
        suspended: stats.suspended_users,
        upcoming: stats.upcoming_rides,
        inProgress: stats.rides_in_progress,
        done: stats.rides_done,
        pending: stats.pending_bookings,
        flags: stats.open_flags,
      },
      { students: 6, admins: 1, suspended: 1, upcoming: 2, inProgress: 1, done: 1, pending: 1, flags: 1 },
    );
  });

  it("her kutunun sayısı açtığı listedeki satır sayısıyla aynı", async () => {
    const count = async (url, key) => (await api(admin).get(url)).body[key].length;
    assert.equal(await count("/api/admin/rides?status=upcoming", "rides"), stats.upcoming_rides);
    assert.equal(await count("/api/admin/rides?status=in_progress", "rides"), stats.rides_in_progress);
    assert.equal(await count("/api/admin/rides?status=done", "rides"), stats.rides_done);
    assert.equal(await count("/api/admin/bookings", "bookings"), stats.pending_bookings);
    assert.equal(await count("/api/admin/flags?status=open", "flags"), stats.open_flags);
    assert.equal(await count("/api/admin/users?filter=students", "users"), stats.students);
    assert.equal(await count("/api/admin/users?filter=admins", "users"), stats.admins);
    assert.equal(await count("/api/admin/users?filter=suspended", "users"), stats.suspended_users);
    assert.equal(await count("/api/admin/users?filter=new", "users"), stats.new_students_week);
    assert.equal(await count("/api/tracking/live", "rides"), stats.rides_in_progress);
  });

  it("kullanıcı araması ada ve e-postaya göre çalışır", async () => {
    const named = await createUser({ name: "Zeynep Aramalı" });
    const res = await api(admin).get("/api/admin/users?search=aramal");
    assert.deepEqual(res.body.users.map((u) => u.id), [named.id]);
  });
});
