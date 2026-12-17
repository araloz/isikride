-- İlana özel seçenekler (ilan verirken işaretlenir): bagaj yeri var, sigara içilmez, müzik...
-- Geçerli değerler ve birlikte seçilemeyenler utils/constants.js'te (RIDE_OPTIONS).
ALTER TABLE rides ADD COLUMN options TEXT[] NOT NULL DEFAULT '{}';

-- Aramada "şu seçenekleri olan ilanlar" filtresi (options @> ARRAY[...]) için.
CREATE INDEX rides_options_idx ON rides USING GIN (options);
