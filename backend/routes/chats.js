import { Router } from "express";
import { pool } from "../db.js";
import { logAction } from "../utils/audit.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { MESSAGES_PAGE_SIZE } from "../utils/constants.js";
import { conversationSummary, markRead, openConversation, postMessage } from "../services/chat.js";
import { broadcastMessage, broadcastRead } from "../realtime/socket.js";

const router = Router();

router.use(requireAuth);

// Servisten gelen { ok:false, status, error, code } sonucunu HTTP cevabına çevirir.
const sendFailure = (res, result) => res.status(result.status).json({ error: result.error, code: result.code });

// GET /api/chats → sohbetlerim: karşı taraf, son mesaj, okunmamış sayısı (en son hareket en üstte)
router.get("/", async (req, res) => {
  const result = await pool.query(
    `SELECT b.id AS booking_id, b.status AS booking_status,
            r.id AS ride_id, r.origin_name, r.destination_name, r.departure_time,
            CASE WHEN r.driver_id = $1 THEN 'driver' ELSE 'passenger' END AS my_role,
            CASE WHEN r.driver_id = $1 THEN p.full_name ELSE d.full_name END AS other_name,
            last.body AS last_message, last.created_at AS last_message_at,
            (last.sender_id = $1) AS last_message_mine,
            (SELECT count(*)::int FROM messages m
               WHERE m.booking_id = b.id AND m.read_at IS NULL AND m.sender_id IS DISTINCT FROM $1) AS unread_count
     FROM bookings b
     JOIN rides r ON r.id = b.ride_id
     JOIN users d ON d.id = r.driver_id
     JOIN users p ON p.id = b.passenger_id
     -- Her sohbetin EN SON mesajı (yoksa NULL)
     LEFT JOIN LATERAL (
       SELECT m.body, m.created_at, m.sender_id
       FROM messages m WHERE m.booking_id = b.id
       ORDER BY m.created_at DESC LIMIT 1
     ) last ON true
     WHERE (b.passenger_id = $1 OR r.driver_id = $1)
       -- Açık istekler her zaman; kapanmışlar sadece içinde mesaj varsa listelenir.
       AND (b.status IN ('pending', 'confirmed') OR last.created_at IS NOT NULL)
     ORDER BY COALESCE(last.created_at, b.requested_at) DESC
     LIMIT 100`,
    [req.user.id],
  );

  const chats = result.rows;
  const totalUnread = chats.reduce((sum, chat) => sum + chat.unread_count, 0);
  res.json({ chats, totalUnread });
});

// GET /api/chats/:bookingId/messages?before=<ISO zaman>&limit=50
// En yeni mesajlardan başlar; daha eskileri için en eski mesajın zamanını "before" olarak gönder.
router.get("/:bookingId/messages", async (req, res) => {
  const opened = await openConversation(req.user, req.params.bookingId);
  if (!opened.ok) return sendFailure(res, opened);
  const { conversation, role } = opened;

  const limit = Math.min(Number.parseInt(req.query.limit, 10) || MESSAGES_PAGE_SIZE, MESSAGES_PAGE_SIZE);
  const before = req.query.before ? new Date(req.query.before) : null;
  if (before && Number.isNaN(before.getTime())) {
    return res.status(400).json({ error: "before geçerli bir tarih olmalı." });
  }

  const result = await pool.query(
    `SELECT id, sender_id, body, created_at, read_at
     FROM messages
     WHERE booking_id = $1 AND ($2::timestamptz IS NULL OR created_at < $2)
     ORDER BY created_at DESC
     LIMIT $3`,
    [conversation.booking_id, before, limit + 1],
  );

  const hasMore = result.rows.length > limit;
  // Ekranda eskiden yeniye gösterilsin diye ters çeviriyoruz.
  const messages = result.rows.slice(0, limit).reverse().map((m) => ({ ...m, mine: m.sender_id === req.user.id }));

  // Admin şikâyet incelerken sohbeti okuduysa bu kayıt altına alınır (hesap verebilirlik).
  if (role === "admin") {
    await logAction(pool, {
      userId: req.user.id,
      action: "chat.viewed_by_admin",
      details: { bookingId: conversation.booking_id, rideId: conversation.ride_id },
      req,
    });
  }

  res.json({ conversation: conversationSummary(conversation, role), messages, hasMore });
});

// POST /api/chats/:bookingId/messages  body: { body }
// (Aynı işlem WebSocket'ten "chat:send" ile de yapılabilir; iki yol da aynı kuralları kullanır.)
router.post("/:bookingId/messages", async (req, res) => {
  const result = await postMessage(req.user, req.params.bookingId, req.body.body);
  if (!result.ok) return sendFailure(res, result);

  // Bağlı olan taraflara anında ilet.
  broadcastMessage(result.conversation, result.message);
  res.status(201).json({ message: { ...result.message, mine: true } });
});

// POST /api/chats/:bookingId/read → karşı tarafın okunmamış mesajlarını "okundu" yap
router.post("/:bookingId/read", async (req, res) => {
  const result = await markRead(req.user, req.params.bookingId);
  if (!result.ok) return sendFailure(res, result);

  if (result.role !== "admin") broadcastRead(result.conversation, req.user.id, result.markedRead);
  res.json({ markedRead: result.markedRead });
});

export default router;
