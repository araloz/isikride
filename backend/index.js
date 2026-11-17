import { config } from "./config.js";
import { app } from "./app.js";

app.listen(config.port, () => {
  console.log(`Sunucu çalışıyor: http://localhost:${config.port}`);
});