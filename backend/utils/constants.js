// Sürücünün koltuk isteğine yanıt verme süresi.
export const BOOKING_TIMEOUT_MINUTES = 30;
export const BOOKING_TIMEOUT_MS = BOOKING_TIMEOUT_MINUTES * 60 * 1000;

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;