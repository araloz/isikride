import { useTranslation } from "react-i18next";
import { REVIEW_TAG_ICONS } from "../api/reviews.js";
import StarRating from "./StarRating.jsx";
import { formatDate } from "../utils/format.js";

// Bir kullanıcı hakkında yazılan son değerlendirmeler (GET /api/users/:id → recent_reviews)
export default function ReviewList({ reviews }) {
  const { t } = useTranslation();
  if (reviews.length === 0) return <p className="muted-text">{t("publicProfile.noReviews")}</p>;
  return (
    <ul className="review-list">
      {reviews.map((review) => (
        <li key={review.id} className={`review-item ${review.isPenalty ? "review-item--penalty" : ""}`}>
          <div className="review-item-head">
            <StarRating value={review.rating} readOnly size="sm" />
            <span className="muted-text">{formatDate(review.createdAt)}</span>
          </div>
          {review.tags.length > 0 && (
            <div className="pref-chips">
              {review.tags.map((tag) => (
                <span key={tag} className="tag">{REVIEW_TAG_ICONS[tag]} {t(`rating.tags.${tag}`)}</span>
              ))}
            </div>
          )}
          {review.isPenalty && <p className="review-penalty-text">⚠️ {t("publicProfile.penalty")}</p>}
          {review.comment && <p className="rate-card-comment">“{review.comment}”</p>}
          <p className="field-hint">— {review.isPenalty ? t("publicProfile.penaltyAuthor") : review.authorName}</p>
        </li>
      ))}
    </ul>
  );
}
