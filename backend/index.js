import { config } from "./config.js";
import { app } from "./app.js";
import { startTimeoutWorker } from "./workers/timeoutWorker.js";
import { initRealtime } from "./realtime/socket.js";

const server = app.listen(config.port, () => {
  console.log(`Sunucu çalışıyor: http://localhost:${config.port}`);
  startTimeoutWorker();
});

// WebSocket, HTTP sunucusuyla AYNI portu kullanır (SDD: tek port).
initRealtime(server);
