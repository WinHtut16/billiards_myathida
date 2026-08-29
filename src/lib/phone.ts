/**
 * Normal admins sign in with a phone number, not email — non-tech staff
 * don't manage individual email accounts. Supabase Auth still needs an
 * email string internally, so we synthesize one from the phone number.
 * Never build this suffix inline elsewhere; always go through phoneToEmail.
 *
 * This is the SHARED staff domain, the same one futsal uses. All three
 * businesses now sit in one Supabase project with one auth.users, so a staff
 * member is one account across the portal rather than one per business. The
 * old billiards-only "myathida.local" is retired; nothing was live on it.
 *
 * The hub login form resolves an all-digits entry to {digits}@akoatp-staff.com
 * and anything else to {username}@akoatp-staff.com, so the two conventions
 * coexist without a lookup. Avoid creating a futsal staff username that is
 * entirely digits, which would collide with a phone number.
 */
const SYNTHETIC_EMAIL_DOMAIN = "akoatp-staff.com";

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
