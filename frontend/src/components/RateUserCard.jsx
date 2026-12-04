import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { createReview, REVIEW_TAG_ICONS, REVIEW_TAGS } from "../api/reviews.js";
import Button from "./Button.jsx";
import ErrorBox from "./ErrorBox.jsx";
import StarRating from "./StarRating.jsx";
import { showToast } from "../utils/toast.js";
import { getInitials } from "../utils/format.js";
import { MAX_REVIEW_COMMENT_LENGTH } from "../utils/constants.js";

// Bir kişiyi (sürücü ya da yolcu) tamamlanmış bir yolculuk için puanlama kartı.
// pending: { rideId, targetId, targetName, targetRole, originName?, destinationName? }
// showRoute: kartın üstünde yolculuk adını da göster (Yolculuklarım'daki liste için)
export default function RateUserCard({ pending, showRoute = false, onRated }) {
  const { t } = useTranslation();
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState([]);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  function toggleTag(tag) {
    setTags((cur) => (cur.includes(tag) ? cur.filter((x) => x !== tag) : [...cur, tag]));
  }

  async function submit(event) {
    event.preventDefault();
    if (rating === 0) return;
    setBusy(true);
    setError("");
    try {
      await createReview({ rideId: pending.rideId, targetId: pending.targetId, rating, tags, comment });
      showToast(t("rating.thanks"), "success");
      setDone({ rating, tags, comment: comment.trim() });
      if (onRated) onRated(pending);
    } catch (err) {
      setError(err.message);
      if (err.code === "REVIEW_ALREADY_EXISTS" && onRated) onRated(pending);
    } finally {
      setBusy(false);
    }
  }

  // Sürücüye özel etiketler (güvenli sürüş, temiz araç, iyi rota) yolcu puanlanırken gizlenir.
  const visibleTags =
    pending.targetRole === "passenger"
      ? REVIEW_TAGS.filter((tag) => ["punctual", "friendly", "respectful"].includes(tag))
      : REVIEW_TAGS;

  return (
    <div className="rate-card">
      {showRoute && pending.originName && (
        <p className="rate-card-route">
          <bdi>{pending.originName}</bdi> {t("trip.arrow")} <bdi>{pending.destinationName}</bdi>
        </p>
      )}
      <div className="rate-card-person">
        <span className="avatar avatar--small" aria-hidden="true">{getInitials(pending.targetName)}</span>
        <Link to={`/users/${pending.targetId}`}><strong>{pending.targetName}</strong></Link>
        <span className="tag tag--muted">{t(`rating.role.${pending.targetRole}`)}</span>
      </div>

      {done ? (
        <div className="rate-card-done">
          <span className="muted-text">{t("rating.yourRating")}</span>
          <StarRating value={done.rating} readOnly size="sm" />
          {done.tags.length > 0 && (
            <div className="pref-chips">
              {done.tags.map((tag) => (
                <span key={tag} className="tag">{REVIEW_TAG_ICONS[tag]} {t(`rating.tags.${tag}`)}</span>
              ))}
            </div>
          )}
          {done.comment && <p className="rate-card-comment">“{done.comment}”</p>}
        </div>
      ) : (
        <form onSubmit={submit}>
          <StarRating value={rating} onChange={setRating} />
          <div className="pref-chips">
            {visibleTags.map((tag) => (
              <button
                key={tag}
                type="button"
                className="chip-button"
                aria-pressed={tags.includes(tag)}
                onClick={() => toggleTag(tag)}
              >
                {REVIEW_TAG_ICONS[tag]} {t(`rating.tags.${tag}`)}
              </button>
            ))}
          </div>
          <textarea
            className="textarea"
            rows={2}
            maxLength={MAX_REVIEW_COMMENT_LENGTH}
            placeholder={t("rating.commentPlaceholder")}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <ErrorBox message={error} />
          <Button type="submit" loading={busy} disabled={rating === 0}>
            {t("rating.submit")}
          </Button>
        </form>
      )}
    </div>
  );
}
