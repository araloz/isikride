const UNIVERSITY_EMAIL_REGEX =
  /^[a-z0-9._%+-]+@(isik\.edu\.tr|isikun\.edu\.tr)$/i;

export function isUniversityEmail(email) {
  return UNIVERSITY_EMAIL_REGEX.test(email);
}

// @isikun.edu.tr → eğitim görevlisi (öğrenci numarası yok). @isik.edu.tr → öğrenci.
export function isStaffEmail(email) {
  return /@isikun\.edu\.tr$/i.test(email);
}
