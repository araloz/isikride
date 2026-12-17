// Sürücü-yolcu sohbeti: kim okuyabilir, kim yazabilir, "benim" mesajlarım doğru mu.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { api, confirmedTrip, finishedTrip, createRide, createUser, pool, requestSeat } from "./helpers.js";

const send = (user, bookingId, body) => api(user).post(`/api/chats/${bookingId}/messages`).send({ body });
const read = (user, bookingId) => api(user).get(`/api/chats/${bookingId}/messages`);

describe("Sohbet", () => {
  it("sürücü ve yolcu mesajlaşır; herkes kendi mesajını 'benim', karşı tarafınkini 'karşı taraf' görür", async () => {
    const { driver, passenger, booking } = await confirmedTrip();
    assert.equal((await send(passenger, booking.id, "Merhaba, metro çıkışındayım")).status, 201);
    assert.equal((await send(driver, booking.id, "Tamam, 5 dk'ya oradayım")).status, 201);

    const asPassenger = await read(passenger, booking.id);
    assert.equal(asPassenger.status, 200);
    assert.deepEqual(asPassenger.body.messages.map((m) => m.mine), [true, false]);

    const asDriver = await read(driver, booking.id);
    assert.deepEqual(asDriver.body.messages.map((m) => m.mine), [false, true]);
  });

  it("sohbetin başlığında KARŞI tarafın adı yazar", async () => {
    const { driver, passenger, booking } = await confirmedTrip();
    const asPassenger = await read(passenger, booking.id);
    assert.equal(asPassenger.body.conversation.otherUser.id, driver.id);
    assert.equal(asPassenger.body.conversation.otherUser.name, driver.full_name);

    const asDriver = await read(driver, booking.id);
    assert.equal(asDriver.body.conversation.otherUser.id, passenger.id);
    assert.equal(asDriver.body.conversation.otherUser.name, passenger.full_name);
  });

  it("dışarıdan biri sohbeti okuyamaz ve yazamaz", async () => {
    const { booking } = await confirmedTrip();
    const outsider = await createUser();
    assert.equal((await read(outsider, booking.id)).status, 403);
    assert.equal((await send(outsider, booking.id, "selam")).status, 403);
  });

  it("yönetici sadece şikâyet konusu sohbeti okuyabilir, yazamaz", async () => {
    const { driver, passenger, ride, booking } = await finishedTrip();
    const admin = await createUser({ role: "admin" });
    assert.equal((await read(admin, booking.id)).status, 403, "şikâyet yokken okuyamamalı");

    await api(passenger).post("/api/flags").send({ rideId: ride.id, reportedUserId: driver.id, reason: "harassment" });
    const res = await read(admin, booking.id);
    assert.equal(res.status, 200);
    assert.equal(res.body.conversation.canWrite, false);
    assert.equal((await send(admin, booking.id, "Yönetici yazıyor")).status, 403);

    const log = await pool.query("SELECT 1 FROM audit_logs WHERE action_type = 'chat.viewed_by_admin' AND user_id = $1", [admin.id]);
    assert.equal(log.rowCount, 1, "yöneticinin okuması kayda geçmeli");
  });

  it("boş mesaj gönderilemez; saniyede birden fazla mesaj engellenir", async () => {
    const { passenger, booking } = await confirmedTrip();
    assert.equal((await send(passenger, booking.id, "   ")).status, 400);
    assert.equal((await send(passenger, booking.id, "bir")).status, 201);
    const tooFast = await send(passenger, booking.id, "iki");
    assert.equal(tooFast.status, 429);
    assert.equal(tooFast.body.code, "MESSAGE_TOO_FREQUENT");
  });

  it("istek reddedilince sohbet kapanır", async () => {
    const driver = await createUser();
    const passenger = await createUser();
    const ride = await createRide(driver);
    const booking = await requestSeat(passenger, ride);
    assert.equal((await send(passenger, booking.id, "Yer var mı?")).status, 201, "beklerken yazılabilmeli");

    await api(driver).post(`/api/bookings/${booking.id}/reject`);
    const res = await send(passenger, booking.id, "Neden?");
    assert.equal(res.status, 409);
    assert.equal(res.body.code, "CHAT_CLOSED");
  });

  it("okunmamış mesaj sayısı doğru; 'okundu' deyince sıfırlanır", async () => {
    const { driver, passenger, booking } = await confirmedTrip();
    await send(passenger, booking.id, "Geliyor musun?");

    const before = await api(driver).get("/api/chats");
    assert.equal(before.body.chats.find((c) => c.booking_id === booking.id).unread_count, 1);

    const marked = await api(driver).post(`/api/chats/${booking.id}/read`);
    assert.equal(marked.body.markedRead, 1);
    const after = await api(driver).get("/api/chats");
    assert.equal(after.body.totalUnread, 0);
  });
});
