import bookingRoutes from "./routes/bookings.js";
import express from "express";
import healthRoutes from "./routes/health.js";
import reviewRoutes from "./routes/reviews.js";
import userRoutes from "./routes/users.js";
import authRoutes from "./routes/auth.js";
import {notFound, errorHandler} from "./middleware/errorHandlers.js";
import rideRoutes from "./routes/rides.js";
import flagRoutes from "./routes/flags.js";
import adminRoutes from "./routes/admin.js";
import trackingRoutes from "./routes/tracking.js";
import chatRoutes from "./routes/chats.js";
import { addErrorCodes } from "./middleware/errorCodes.js";

export const app = express();
// En başta: bozuk JSON gibi express.json()'un kendi hataları da kod alsın.
app.use(addErrorCodes);
app.use(express.json());
// Gövdesiz POST isteklerinde (ör. notsuz "bildirimi kapat") req.body boş nesne olsun;
// Express 5 onu undefined bırakıyor ve "const { note } = req.body" sunucuyu çökertiyordu.
app.use((req, res, next) => {
  req.body ??= {};
  next();
});

app.get("/", (req, res) => {
    res.send("Merhaba, IşıkRide!");
});

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/rides", rideRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/users", userRoutes);
app.use("/api/flags", flagRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/tracking", trackingRoutes);
app.use("/api/chats", chatRoutes);

app.use(notFound);
app.use(errorHandler);