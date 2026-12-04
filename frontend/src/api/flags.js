import { apiFetch } from "./client.js";

// Backend'deki FLAG_REASONS ile AYNI olmalı.
export const FLAG_REASONS = ["unsafe_driving", "no_show", "harassment", "fake_profile", "other"];
export const MAX_FLAG_DESCRIPTION_LENGTH = 500;

// POST /api/flags — bir yolculuğu ve/veya kullanıcıyı şikayet et.
export async function createFlag({ rideId, reportedUserId, reason, description = "" }) {
  const body = { reason };
  if (rideId) body.rideId = rideId;
  if (reportedUserId) body.reportedUserId = reportedUserId;
  if (description.trim() !== "") body.description = description.trim();
  const data = await apiFetch("/flags", { method: "POST", body });
  return data.flag;
}
