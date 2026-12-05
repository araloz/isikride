import { useEffect, useState } from "react";
import { listChats } from "../api/chats.js";
import { useSocketEvent } from "../realtime/socket.js";

// Alt menüdeki "Mesajlar" rozeti: okunmamış mesaj sayısı.
// Yeni mesaj gelince (chat:message) ya da bir sohbet okununca ("isikride:chats-read") yenilenir.
export function notifyChatsRead() {
  window.dispatchEvent(new Event("isikride:chats-read"));
}

export function useUnreadChats() {
  const [total, setTotal] = useState(0);

  function refresh() {
    listChats()
      .then((result) => setTotal(result.totalUnread))
      .catch(() => {});
  }

  useEffect(() => {
    refresh();
    window.addEventListener("isikride:chats-read", refresh);
    return () => window.removeEventListener("isikride:chats-read", refresh);
  }, []);

  useSocketEvent("chat:message", (event) => {
    if (!event.message?.mine) setTotal((n) => n + 1);
  });

  return total;
}
