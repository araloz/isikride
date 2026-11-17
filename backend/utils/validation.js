const UNIVERSITY_EMAIL_REGEX =
  /^[a-z0-9._%+-]+@(isik\.edu\.tr|isikun\.edu\.tr)$/i;

export function isUniversityEmail(email) {
  return UNIVERSITY_EMAIL_REGEX.test(email);
}