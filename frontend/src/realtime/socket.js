import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import { getToken } from "../api/client.js";

// Backend'le tek bir WebSocket bağlantısı (Socket.IO). Vite, "/socket.io" isteklerini
// backend'e iletir (vite.config.js). Token değişirse (çıkış/giriş) bağlantı yenilenir.
let socket = null;
let socketToken = null;

export function getSocket() {
  const token = getToken();
  if (!token) return null;
  if (socket && socketToken === token) return socket;

  if (socket) socket.disconnect();
  socketToken = token;
  socket = io({ auth: { token }, transports: ["websocket"] });
  return socket;
}

// Çıkışta: bağlantıyı kapat ki çıkış yapan tarayıcıya artık konum/mesaj gelmesin.
export function disconnectSocket() {
  if (socket) socket.disconnect();
  socket = null;
  socketToken = null;
}

// Bir sunucu olayını dinler; bileşen kapanınca dinlemeyi bırakır.
// handler her render'da değişse de yeniden abone olmamak için ref'te tutulur.
export function useSocketEvent(event, handler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const s = getSocket();
    if (!s) return undefined;
    const listener = (payload) => handlerRef.current(payload);
    s.on(event, listener);
    return () => s.off(event, listener);
  }, [event]);
}

// Bağlantı yeniden kurulunca (internet gidip geldiyse) çağrılır: kaçan konumları
// tamamlamak için sayfa veriyi tekrar çekebilir.
export function useSocketReconnect(handler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const s = getSocket();
    if (!s) return undefined;
    let firstConnect = !s.connected;
    const listener = () => {
      if (firstConnect) {
        firstConnect = false;
        return;
      }
      handlerRef.current();
    };
    s.on("connect", listener);
    return () => s.off("connect", listener);
  }, []);
}
