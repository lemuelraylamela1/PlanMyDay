export type RsvpStatusValue = "PENDING" | "ACCEPTED" | "DECLINED" | "TENTATIVE";

export interface InvitationCheckIn {
  qrDataUrl: string;
  fullName: string;
  downloadUrl?: string;
}

export interface InvitationGuest {
  name: string;
  plusOneAllowed: boolean;
  /** Seats reserved on this invitation (0 = automatic). */
  pax?: number;
  /** Principal sponsors: the Ninang already named on the invite (no plus-one prompt). */
  sponsorPartnerName?: string | null;
  rsvpStatus: RsvpStatusValue;
  checkIn?: InvitationCheckIn | null;
}

export interface InvitationResponse {
  attending: boolean;
  partySize: number;
  mealPreference: string | null;
  dietaryRestrictions: string | null;
  plusOneName: string | null;
  message: string | null;
}

export interface InvitationWedding {
  coupleNames: string;
  partner1Name: string | null;
  partner2Name: string | null;
  monogram: string;
  dateLabel: string | null;
  countdownTargetIso: string | null;
  ceremonyTimeLabel: string | null;
  receptionTimeLabel: string | null;
  venueName: string | null;
  venueAddress: string | null;
  dressCode: string | null;
  story: string | null;
}
