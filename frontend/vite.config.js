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
      "/api": "http://localhost:4000"
    }
  }
});
