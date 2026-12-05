// Anlık iletim (WebSocket, Socket.IO). SDD dağıtım diyagramındaki "HTTPS/WSS :443".
//
// Bağlanma (frontend):
//   const socket = io("http://localhost:4000", { auth: { token: "<JWT>" } });
//
// Sunucudan gelen olaylar:
//   "chat:message"  { bookingId, message }              yeni mesaj (iki tarafa da; gönderen kendi diğer sekmelerinde de görsün)
//   "chat:typing"   { bookingId, userId, isTyping }     karşı taraf yazıyor / bıraktı
//   "chat:read"     { bookingId, readerId, markedRead } karşı taraf mesajlarını okudu
//   "ride:location" { rideId, lat, lng, speedKmh, recordedAt, remainingDistanceM, etaAt, offRoute, stoppedSince, alerts }
//                   sürücünün yeni konumu (sürücü, onaylı yolcular ve adminler alır)
//   "ride:status"   { rideId, status }                  yolculuk başladı / bitti / iptal edildi
//
// İstemcinin gönderebileceği olaylar (hepsi cevap/ack fonksiyonu alır: { ok, ... } ya da { ok:false, error, code }):
//   "chat:send"     { bookingId, body }
//   "chat:typing"   { bookingId, isTyping }
//   "chat:read"     { bookingId }
import { Server } from "socket.io";
import { config } from "../config.js";
import { pool } from "../db.js";
import { authenticateToken } from "../utils/authenticate.js";
import { markRead, openConversation, otherParticipantId, postMessage } from "../services/chat.js";

let io = null;

// Her kullanıcının kendi "odası" var: user:<id>. Aynı kişi telefon + bilgisayardan bağlıysa ikisi de bu odada.
const userRoom = (userId) => `user:${userId}`;

// Başka dosyalardan (ör. REST route'ları) bir kullanıcıya olay göndermek için.
// Socket sunucusu kurulmadıysa (ör. testlerde) sessizce hiçbir şey yapmaz.
export function emitToUser(userId, event, payload) {
  if (io) io.to(userRoom(userId)).emit(event, payload);
}

// Bir yolculukla ilgili olayı (canlı konum, başladı/bitti) görmeye yetkili herkese iletir:
// sürücü, onaylı yolcular ve askıda olmayan adminler. Konum hassas bilgi (KVKK) olduğu
// için alıcılar her seferinde veritabanından okunur: yetkisi alınan kişi hemen almaz olur.
export async function broadcastRideEvent(rideId, event, payload) {
  if (!io) return;
  const result = await pool.query(
    `SELECT driver_id AS id FROM rides WHERE id = $1
     UNION
     SELECT passenger_id FROM bookings WHERE ride_id = $1 AND status IN ('confirmed', 'ride_cancelled')
     UNION
     SELECT id FROM users WHERE role = 'admin' AND suspended_at IS NULL`,
    [rideId],
  );
  for (const row of result.rows) {
    emitToUser(row.id, event, payload);
  }
}

// Yeni mesajı iki tarafa da ilet ("mine" alanı her tarafa göre ayarlanır).
export function broadcastMessage(conversation, message) {
  for (const userId of [conversation.driver_id, conversation.passenger_id]) {
    emitToUser(userId, "chat:message", {
      bookingId: conversation.booking_id,
      message: { ...message, mine: message.sender_id === userId },
    });
  }
}

// Okundu bilgisini mesajları yazan tarafa ilet.
export function broadcastRead(conversation, readerId, markedRead) {
  if (markedRead > 0) {
    emitToUser(otherParticipantId(conversation, readerId), "chat:read", {
      bookingId: conversation.booking_id,
      readerId,
      markedRead,
    });
  }
}

// Hata sonucunu ack biçimine çevir.
const failure = (result) => ({ ok: false, error: result.error, code: result.code });

export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: config.appUrl, credentials: true },
  });

  // Bağlantı kurulmadan ÖNCE kimlik doğrulama: HTTP'deki requireAuth'un aynısı.
  io.use(async (socket, next) => {
    const result = await authenticateToken(socket.handshake.auth?.token);
    if (!result.user) {
      const err = new Error(result.error);
      err.data = { code: result.code }; // istemci "connect_error" olayında err.data.code ile görür
      return next(err);
    }
    socket.data.user = result.user;
    next();
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    socket.join(userRoom(user.id));

    // Mesaj gönder (REST'teki POST /api/chats/:id/messages ile AYNI kurallar).
    socket.on("chat:send", async (payload, ack = () => {}) => {
      const result = await postMessage(user, payload?.bookingId, payload?.body);
      if (!result.ok) return ack(failure(result));
      broadcastMessage(result.conversation, result.message);
      ack({ ok: true, message: { ...result.message, mine: true } });
    });

    // "Yazıyor..." — kaydedilmez, sadece karşı tarafa iletilir.
    socket.on("chat:typing", async (payload, ack = () => {}) => {
      const opened = await openConversation(user, payload?.bookingId);
      if (!opened.ok) return ack(failure(opened));
      if (opened.role === "admin") return ack({ ok: false, error: "Yönetici yazamaz.", code: "NOT_CHAT_PARTICIPANT" });
      emitToUser(otherParticipantId(opened.conversation, user.id), "chat:typing", {
        bookingId: opened.conversation.booking_id,
        userId: user.id,
        isTyping: Boolean(payload?.isTyping),
      });
      ack({ ok: true });
    });

    // Okundu işaretle.
    socket.on("chat:read", async (payload, ack = () => {}) => {
      const result = await markRead(user, payload?.bookingId);
      if (!result.ok) return ack(failure(result));
      if (result.role !== "admin") broadcastRead(result.conversation, user.id, result.markedRead);
      ack({ ok: true, markedRead: result.markedRead });
    });
  });

  console.log("Anlık iletim (WebSocket) hazır.");
  return io;
}
