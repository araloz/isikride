CREATE TABLE reviews (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_id      UUID         NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
  author_id    UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id    UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating_score INT          NOT NULL CHECK (rating_score BETWEEN 1 AND 5),
  tags         TEXT[]       NOT NULL DEFAULT '{}',
  comment      VARCHAR(300),
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- Aynı yolculukta aynı kişiye en fazla bir yorum.
  UNIQUE (ride_id, author_id, target_id),
  -- Kimse kendini puanlayamaz.
  CHECK (author_id <> target_id)
);

-- Profil sayfasında "bu kişi hakkındaki yorumlar" aramasını hızlandırır.
CREATE INDEX reviews_target_idx ON reviews (target_id, created_at DESC);