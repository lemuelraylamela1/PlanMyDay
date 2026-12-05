/**
 * Seats an invitation covers.
 *
 * `pax` is set by the couple per guest (e.g. an invite "for 3"). 0 means
 * "automatic": 1 person, or 2 when a plus-one / Ninang is named.
 */
export const MAX_PAX = 20;

export function guestHeadcount(guest: { pax?: number | null; plusOneName?: string | null }) {
  const pax = Math.floor(Number(guest.pax ?? 0));
  if (Number.isFinite(pax) && pax > 0) return Math.min(pax, MAX_PAX);
  return guest.plusOneName?.trim() ? 2 : 1;
}

/** Most people allowed to RSVP on this invitation. */
export function maxPartySize(guest: {
  pax?: number | null;
  plusOneAllowed?: boolean | null;
  plusOneName?: string | null;
}) {
  const pax = Math.floor(Number(guest.pax ?? 0));
  if (Number.isFinite(pax) && pax > 0) return Math.min(pax, MAX_PAX);
  return guest.plusOneAllowed ? 2 : 1;
}
