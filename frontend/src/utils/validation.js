// Backend'deki (backend/utils) regex ile AYNI olmalı.
const UNIVERSITY_EMAIL_REGEX =
  /^[a-z0-9._%+-]+@(isik\.edu\.tr|isikun\.edu\.tr)$/i;

export function isUniversityEmail(email) {
  return UNIVERSITY_EMAIL_REGEX.test(email);
}

export const MIN_PASSWORD_LENGTH = 8;
