import { apiFetch } from "./client.js";

// Backend'deki REVIEW_TAGS ile AYNI olmalı.
export const REVIEW_TAGS = [
  "punctual",
  "safe_driving",
  "friendly",
  "clean_car",
  "good_route",
  "respectful"
];
export const REVIEW_TAG_ICONS = {
  punctual: "⏰",
  safe_driving: "🛡️",
  friendly: "😊",
  clean_car: "✨",
  good_route: "🗺️",
  respectful: "🤝"
};

export function normalizeReviewTags(tags) {
  return (tags || []).filter((tag) => REVIEW_TAGS.includes(tag));
}

// POST /api/reviews — tamamlanmış yolculukta sürücü ↔ onaylı yolcu birbirini puanlar.
export async function createReview({ rideId, targetId, rating, tags = [], comment = "" }) {
  const body = { rideId, targetId, rating };
  if (tags.length > 0) body.tags = tags;
  if (comment.trim() !== "") body.comment = comment.trim();
  const data = await apiFetch("/reviews", { method: "POST", body });
  return data.review;
}

// GET /api/reviews/pending — henüz puanlamadığım kişiler (yolculuk başına)
export async function listPendingReviews() {
  const data = await apiFetch("/reviews/pending");
  return data.pending.map((p) => ({
    rideId: p.ride_id,
    originName: p.origin_name,
    destinationName: p.destination_name,
    finishedAt: p.finished_at,
    targetId: p.target_id,
    targetName: p.target_name ?? "",
    targetRole: p.target_role // "driver" | "passenger"
  }));
}
