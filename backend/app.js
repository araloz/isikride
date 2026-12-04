import bookingRoutes from "./routes/bookings.js";
import express from "express";
import healthRoutes from "./routes/health.js";
import reviewRoutes from "./routes/reviews.js";
import userRoutes from "./routes/users.js";
import authRoutes from "./routes/auth.js";
import {notFound, errorHandler} from "./middleware/errorHandlers.js";
import rideRoutes from "./routes/rides.js";

export const app = express();
app.use(express.json());

app.get("/", (req, res) => {
    res.send("Merhaba, IşıkRide!");
});

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/rides", rideRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/users", userRoutes);

app.use(notFound);
app.use(errorHandler);