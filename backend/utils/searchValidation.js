// GET /api/rides?... arama filtrelerini okur ve doğrular.
// Adresteki (query string) her değer YAZI olarak gelir: "41.17", "2" gibi; burada sayıya çeviriyoruz.
// Dönüş: { error } ya da { filters }

import { COST_TYPES, RIDE_OPTIONS } from "./constants.js";

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;     // 2026-12-05
const TIME_FORMAT = /^([01]\d|2[0-3]):[0-5]\d$/; // 00:00 – 23:59
const SORT_OPTIONS = ["departure", "rating", "seats"];

const DEFAULT_RADIUS_KM = 3;
const MAX_RADIUS_KM = 25;
const MAX_LIMIT = 50;

// "41.17" → 41.17; boş/geçersizse NaN
function toNumber(value) {
  return value === undefined || value === "" ? NaN : Number(value);
}

export function parseSearchQuery(query) {
  const filters = {
    sort: query.sort || "departure",
    limit: MAX_LIMIT,
    offset: 0,
    radiusKm: DEFAULT_RADIUS_KM,
  };

  // Nereden / nereye: enlem ve boylam ikisi birlikte verilmeli.
  for (const [prefix, key] of [["from", "from"], ["to", "to"]]) {
    const latRaw = query[`${prefix}Lat`];
    const lngRaw = query[`${prefix}Lng`];
    if (latRaw === undefined && lngRaw === undefined) continue;

    const lat = toNumber(latRaw);
    const lng = toNumber(lngRaw);
    if (!(lat >= -90 && lat <= 90) || !(lng >= -180 && lng <= 180)) {
      return { error: `${prefix}Lat ve ${prefix}Lng birlikte ve geçerli koordinat olarak verilmeli.` };
    }
    filters[key] = { lat, lng };
  }

  if (query.radiusKm !== undefined) {
    const radius = toNumber(query.radiusKm);
    if (!(radius > 0 && radius <= MAX_RADIUS_KM)) {
      return { error: `radiusKm 0 ile ${MAX_RADIUS_KM} arasında olmalı.` };
    }
    filters.radiusKm = radius;
  }

  if (query.date !== undefined) {
    if (!DATE_FORMAT.test(query.date) || Number.isNaN(new Date(query.date).getTime())) {
      return { error: "date YYYY-AA-GG biçiminde olmalı (ör. 2026-12-05)." };
    }
    filters.date = query.date;
  }

  for (const key of ["timeFrom", "timeTo"]) {
    if (query[key] === undefined) continue;
    if (!TIME_FORMAT.test(query[key])) {
      return { error: `${key} SS:DD biçiminde olmalı (ör. 16:30).` };
    }
    filters[key] = query[key];
  }
  if (filters.timeFrom && filters.timeTo && filters.timeFrom > filters.timeTo) {
    return { error: "timeFrom, timeTo'dan sonra olamaz." };
  }

  if (query.seats !== undefined) {
    const seats = toNumber(query.seats);
    if (!Number.isInteger(seats) || seats < 1 || seats > 7) {
      return { error: "seats 1 ile 7 arasında bir tam sayı olmalı." };
    }
    filters.seats = seats;
  }

  if (query.minRating !== undefined) {
    const rating = toNumber(query.minRating);
    if (!(rating >= 1 && rating <= 5)) {
      return { error: "minRating 1 ile 5 arasında olmalı." };
    }
    filters.minRating = rating;
  }

  // options=large_items,no_smoking (virgülle ayrılmış)
  if (query.options !== undefined && query.options !== "") {
    const options = [...new Set(String(query.options).split(",").map((o) => o.trim()).filter(Boolean))];
    if (options.some((o) => !RIDE_OPTIONS.includes(o))) {
      return { error: `options şunlardan oluşmalı: ${RIDE_OPTIONS.join(", ")}` };
    }
    if (options.length > 0) filters.options = options;
  }

  // cost=free | paid
  if (query.cost !== undefined && query.cost !== "") {
    if (!COST_TYPES.includes(query.cost)) {
      return { error: `cost şunlardan biri olmalı: ${COST_TYPES.join(", ")}` };
    }
    filters.costType = query.cost;
  }

  if (!SORT_OPTIONS.includes(filters.sort)) {
    return { error: `sort şunlardan biri olmalı: ${SORT_OPTIONS.join(", ")}` };
  }

  if (query.limit !== undefined) {
    const limit = toNumber(query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
      return { error: `limit 1 ile ${MAX_LIMIT} arasında olmalı.` };
    }
    filters.limit = limit;
  }
  if (query.offset !== undefined) {
    const offset = toNumber(query.offset);
    if (!Number.isInteger(offset) || offset < 0) {
      return { error: "offset 0 ya da pozitif bir tam sayı olmalı." };
    }
    filters.offset = offset;
  }

  return { filters };
}
