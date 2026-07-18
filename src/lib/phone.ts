/**
 * Normal admins sign in with a phone number, not email — non-tech staff
 * don't manage individual email accounts. Supabase Auth still needs an
 * email string internally, so we synthesize one from the phone number.
 * Never build this suffix inline elsewhere; always go through phoneToEmail.
 */
const SYNTHETIC_EMAIL_DOMAIN = "myathida.local";

export function normalizePhone(raw: string): string {
  return raw.replace(/[^0-9]/g, "");
}

/** Loose Myanmar mobile check: digits only, 7-10 digits, optional 09 prefix. */
export function isValidMyanmarPhone(digits: string): boolean {
  return /^(09)?\d{7,10}$/.test(digits);
}

export function phoneToEmail(digits: string): string {
  return `${digits}@${SYNTHETIC_EMAIL_DOMAIN}`;
}
