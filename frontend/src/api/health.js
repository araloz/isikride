import { apiFetch } from "./client.js";

// GET /api/health → { status: "ok" | "degraded", database, time, uptimeSeconds }
// Backend ayakta ama veritabanı kapalıysa status "degraded" döner.
export async function getHealth() {
  return apiFetch("/health");
}
