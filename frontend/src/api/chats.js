import { apiFetch, messageFor, toQuery } from "./client.js";
import { getSocket } from "../realtime/socket.js";

// Sürücü ↔ yolcu sohbeti. Her koltuk isteği (booking) bir sohbettir.
// Backend: routes/chats.js (REST) + realtime/socket.js (anlık: chat:message, chat:typing, chat:read)
//   GET  /api/chats                          → { chats, totalUnread }
//   GET  /api/chats/:bookingId/messages      → { conversation, messages, hasMore }  (?before=ISO&limit=50)
//   POST /api/chats/:bookingId/messages      { body } → { message }
//   POST /api/chats/:bookingId/read          → { markedRead }

export const MESSAGE_MAX_LENGTH = 1000; // backend: utils/constants.js

export function normalizeMessage(raw) {
  return {
    id: raw.id,
    senderId: raw.sender_id,
    body: raw.body,
    createdAt: raw.created_at,
    readAt: raw.read_at ?? null,
    mine: Boolean(raw.mine)
  };
}

function normalizeChat(raw) {
  return {
    bookingId: raw.booking_id,
    bookingStatus: raw.booking_status,
    rideId: raw.ride_id,
    originName: raw.origin_name,
    destinationName: raw.destination_name,
    departureTime: raw.departure_time,
    myRole: raw.my_role, // "driver" | "passenger"
    otherName: raw.other_name ?? "",
    lastMessage: raw.last_message ?? null,
    lastMessageAt: raw.last_message_at ?? null,
    lastMessageMine: Boolean(raw.last_message_mine),
    unreadCount: Number(raw.unread_count ?? 0)
  };
}

export async function listChats() {
  const data = await apiFetch("/chats");
  return { chats: data.chats.map(normalizeChat), totalUnread: Number(data.totalUnread ?? 0) };
}

// before: en eski yüklenmiş mesajın zamanı (daha eskilerini getirmek için)
export async function getMessages(bookingId, before) {
  const data = await apiFetch(`/chats/${encodeURIComponent(bookingId)}/messages${toQuery({ before })}`);
  return {
    conversation: data.conversation,
    messages: data.messages.map(normalizeMessage),
    hasMore: Boolean(data.hasMore)
  };
}

// Önce WebSocket ile gönderir (daha hızlı); bağlantı yoksa normal istekle.
export function sendMessage(bookingId, body) {
  const socket = getSocket();
  if (socket?.connected) {
    return new Promise((resolve, reject) => {
      socket.timeout(8000).emit("chat:send", { bookingId, body }, (timeoutErr, ack) => {
        if (timeoutErr) {
          // Cevap gelmediyse normal istekle dene.
          postMessage(bookingId, body).then(resolve, reject);
          return;
        }
        if (ack?.ok) resolve(normalizeMessage(ack.message));
        else {
          const error = new Error(messageFor(ack?.code, ack?.error));
          error.code = ack?.code;
          reject(error);
        }
      });
    });
  }
  return postMessage(bookingId, body);
}

async function postMessage(bookingId, body) {
  const data = await apiFetch(`/chats/${encodeURIComponent(bookingId)}/messages`, {
    method: "POST",
    body: { body }
  });
  return normalizeMessage(data.message);
}

export async function markChatRead(bookingId) {
  const socket = getSocket();
  if (socket?.connected) {
    socket.emit("chat:read", { bookingId }, () => {});
    return;
  }
  await apiFetch(`/chats/${encodeURIComponent(bookingId)}/read`, { method: "POST" }).catch(() => {});
}

export function sendTyping(bookingId, isTyping) {
  const socket = getSocket();
  if (socket?.connected) socket.emit("chat:typing", { bookingId, isTyping }, () => {});
}
