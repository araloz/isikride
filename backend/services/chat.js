// Sohbet kuralları tek yerde: hem normal API (routes/chats.js) hem de anlık iletim
// (WebSocket, realtime/socket.js) bu fonksiyonları kullanır.
import { pool } from "../db.js";
import { CHAT_OPEN_AFTER_RIDE_HOURS, MESSAGE_MAX_LENGTH, MESSAGE_MIN_INTERVAL_MS, UUID_REGEX } from "../utils/constants.js";

// Bir sohbetin (= bir koltuk isteğinin) bilgileri; yoksa undefined.
export async function getConversation(bookingId) {
  const result = await pool.query(
    `SELECT b.id AS booking_id, b.status AS booking_status, b.passenger_id,
            r.id AS ride_id, r.driver_id, r.status AS ride_status, r.departure_time, r.finished_at,
            r.origin_name, r.destination_name,
            d.full_name AS driver_name, p.full_name AS passenger_name,
            -- Admin sadece şikâyet konusu olan sohbetleri okuyabilir (KVKK).
            EXISTS (
              SELECT 1 FROM flags f
              WHERE f.ride_id = r.id OR f.reported_user_id IN (r.driver_id, b.passenger_id)
            ) AS has_flag
     FROM bookings b
     JOIN rides r ON r.id = b.ride_id
     JOIN users d ON d.id = r.driver_id
     JOIN users p ON p.id = b.passenger_id
     WHERE b.id = $1`,
    [bookingId],
  );
  return result.rows[0];
}

// Kullanıcının bu sohbetteki rolü: "driver", "passenger", "admin" (sadece okur) ya da null (erişemez).
export function roleInConversation(conversation, user) {
  if (user.id === conversation.driver_id) return "driver";
  if (user.id === conversation.passenger_id) return "passenger";
  if (user.role === "admin" && conversation.has_flag) return "admin";
  return null;
}

// Sohbete hâlâ yazılabilir mi? Yazılamıyorsa sebebini de döndürür.
export function writeStatus(conversation) {
  if (!["pending", "confirmed"].includes(conversation.booking_status)) {
    return { canWrite: false, reason: "Bu koltuk isteği sonuçlandığı için sohbet kapandı." };
  }
  if (conversation.ride_status === "cancelled") {
    return { canWrite: false, reason: "Yolculuk iptal edildiği için sohbet kapandı." };
  }
  if (conversation.ride_status === "done") {
    const closesAt = new Date(conversation.finished_at).getTime() + CHAT_OPEN_AFTER_RIDE_HOURS * 3600 * 1000;
    if (Date.now() > closesAt) {
      return { canWrite: false, reason: "Yolculuk biteli 24 saatten fazla olduğu için sohbet kapandı." };
    }
  }
  return { canWrite: true, reason: null };
}

// Sohbetin iki tarafından, verilen kullanıcı OLMAYANIN id'si.
export function otherParticipantId(conversation, userId) {
  return userId === conversation.driver_id ? conversation.passenger_id : conversation.driver_id;
}

// Cevapta dönecek sohbet özeti: "karşı taraf" bakan kişiye göre değişir.
export function conversationSummary(conversation, role) {
  const { canWrite, reason } = writeStatus(conversation);
  const otherIsDriver = role !== "driver";
  return {
    bookingId: conversation.booking_id,
    rideId: conversation.ride_id,
    route: `${conversation.origin_name} → ${conversation.destination_name}`,
    departureTime: conversation.departure_time,
    myRole: role,
    otherUser: otherIsDriver
      ? { id: conversation.driver_id, name: conversation.driver_name, role: "driver" }
      : { id: conversation.passenger_id, name: conversation.passenger_name, role: "passenger" },
    canWrite: role !== "admin" && canWrite,
    closedReason: role === "admin" ? "Yönetici olarak sadece okuyabilirsin." : reason,
  };
}

// ---- REST ve WebSocket'in ortak kullandığı işlemler ----
// Hepsi aynı biçimde döner:  { ok: true, ... }  ya da  { ok: false, status, error, code }

// Sohbet var mı ve bu kullanıcı erişebilir mi?
export async function openConversation(user, bookingId) {
  if (typeof bookingId !== "string" || !UUID_REGEX.test(bookingId)) {
    return { ok: false, status: 404, error: "Sohbet bulunamadı.", code: "CHAT_NOT_FOUND" };
  }
  const conversation = await getConversation(bookingId);
  if (!conversation) {
    return { ok: false, status: 404, error: "Sohbet bulunamadı.", code: "CHAT_NOT_FOUND" };
  }
  const role = roleInConversation(conversation, user);
  if (!role) {
    return { ok: false, status: 403, error: "Bu sohbete sadece sürücü ve yolcu erişebilir.", code: "NOT_CHAT_PARTICIPANT" };
  }
  return { ok: true, conversation, role };
}

// Mesaj gönder: erişim, açık mı, uzunluk, saniyede 1 mesaj kuralı, kaydet.
export async function postMessage(user, bookingId, rawBody) {
  const opened = await openConversation(user, bookingId);
  if (!opened.ok) return opened;
  const { conversation, role } = opened;

  if (role === "admin") {
    return { ok: false, status: 403, error: "Yönetici sohbete mesaj yazamaz.", code: "NOT_CHAT_PARTICIPANT" };
  }
  const { canWrite, reason } = writeStatus(conversation);
  if (!canWrite) {
    return { ok: false, status: 409, error: reason, code: "CHAT_CLOSED" };
  }

  const body = typeof rawBody === "string" ? rawBody.trim() : "";
  if (body === "") {
    return { ok: false, status: 400, error: "Mesaj boş olamaz.", code: "VALIDATION_ERROR" };
  }
  if (body.length > MESSAGE_MAX_LENGTH) {
    return { ok: false, status: 400, error: `Mesaj en fazla ${MESSAGE_MAX_LENGTH} karakter olabilir.`, code: "VALIDATION_ERROR" };
  }

  // Spam: aynı kişi bu sohbette saniyede en fazla 1 mesaj.
  const last = await pool.query(
    `SELECT created_at FROM messages
     WHERE booking_id = $1 AND sender_id = $2
     ORDER BY created_at DESC LIMIT 1`,
    [conversation.booking_id, user.id],
  );
  if (last.rows[0] && Date.now() - new Date(last.rows[0].created_at).getTime() < MESSAGE_MIN_INTERVAL_MS) {
    return { ok: false, status: 429, error: "Çok hızlı mesaj gönderiyorsun.", code: "MESSAGE_TOO_FREQUENT" };
  }

  const result = await pool.query(
    `INSERT INTO messages (booking_id, sender_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, booking_id, sender_id, body, created_at, read_at`,
    [conversation.booking_id, user.id, body],
  );

  return { ok: true, conversation, message: result.rows[0] };
}

// Karşı tarafın okunmamış mesajlarını "okundu" yap. (Admin okuyunca taraflar için okundu sayılmaz.)
export async function markRead(user, bookingId) {
  const opened = await openConversation(user, bookingId);
  if (!opened.ok) return opened;
  const { conversation, role } = opened;

  if (role === "admin") {
    return { ok: true, conversation, role, markedRead: 0 };
  }
  const result = await pool.query(
    `UPDATE messages SET read_at = now()
     WHERE booking_id = $1 AND read_at IS NULL AND sender_id IS DISTINCT FROM $2`,
    [conversation.booking_id, user.id],
  );
  return { ok: true, conversation, role, markedRead: result.rowCount };
}
