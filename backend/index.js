import express from "express";

const app = express();
const PORT = 4000;

app.get("/", (req, res) => {
  res.send("Meraba IşıkRide");
});

app.listen(PORT, () => {
  console.log("Snucu çalışıyor: http://localhost:${PORT}");
});
