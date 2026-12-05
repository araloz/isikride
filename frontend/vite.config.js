import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Backend'de CORS yok: tarayıcı istekleri Vite'a ("/api/...") gönderir,
// Vite de bunları arka planda backend'e (localhost:4000) iletir.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": "http://localhost:4000",
      // Anlık iletim (canlı konum, sohbet): WebSocket bağlantısı da backend'e gitsin.
      "/socket.io": { target: "http://localhost:4000", ws: true }
    }
  }
});
