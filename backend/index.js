import express from "express";

const app = express();
const PORT = 4000;

app.get("/", (req, res) => {
  res.send("Meraba IşıkRide");
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "IşıkRide API çalışıyor",
    time: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.listen(PORT, () => {
  console.log("Snucu çalışıyor: http://localhost:${PORT}");
});
