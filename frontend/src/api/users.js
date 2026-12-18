import { apiFetch } from "./client.js";
import { fromApiPreferences } from "../utils/preferences.js";
import { normalizeReviewTags } from "./reviews.js";

const num = (value) => (value === null || value === undefined ? null : Number(value));

// GET /api/users/:id → başka bir kullanıcının herkese açık profili
export async function getUser(id) {
  const data = await apiFetch(`/users/${encodeURIComponent(id)}`);
  const raw = data.user;
  return {
    id: raw.id,
    fullName: raw.full_name ?? "",
    avgRating: num(raw.avg_rating),
    createdAt: raw.created_at ?? null,
    emailVerified: Boolean(raw.email_verified),
    // @isikun.edu.tr → eğitim görevlisi
    isStaff: Boolean(raw.is_staff),
    bio: raw.bio ?? "",
    preferences: fromApiPreferences(raw.preferences),
    driverPreferences: fromApiPreferences(raw.driver_preferences),
    carModel: raw.car_model ?? "",
    carColor: raw.car_color ?? "",
    reviewCount: Number(raw.review_count ?? 0),
    ridesAsDriver: Number(raw.rides_as_driver ?? 0),
    ridesAsPassenger: Number(raw.rides_as_passenger ?? 0),
    recentReviews: (raw.recent_reviews || []).map((r) => ({
      id: r.id,
      rating: Number(r.rating_score),
      tags: normalizeReviewTags(r.tags),
      comment: r.comment ?? "",
      createdAt: r.created_at,
      authorName: r.author_name ?? "",
      // Sistem cezası: yolculuğu başlatmadığı için otomatik 0 yıldız (yazarı yok)
      isPenalty: Boolean(r.is_penalty)
    }))
  };
}
