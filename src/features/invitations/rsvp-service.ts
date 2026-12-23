import "server-only";
import { maxPartySize } from "@/features/guests/pax";

import { revalidatePath } from "next/cache";

import { db } from "@/lib/db";
import { baseEmailTemplate, sendEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { logActivity } from "@/lib/activity";
import { createNotification } from "@/features/notifications/service";
import { ensureGuestCheckInCredential, getGuestCheckInPayload } from "@/features/check-in/service";

export type RsvpCheckInPayload = {
  qrDataUrl: string;
  fullName: string;
  /** HTTP URL for the PNG — needed for in-app browsers (Messenger) that block blob/data downloads. */
  downloadUrl: string;
};

export function weddingIdDownloadUrl(guestCode: string) {
  return `/api/public/wedding-id/${encodeURIComponent(guestCode)}`;
}

type SubmitRsvpInput = {
  weddingId: string;
  guestId: string;
  attending: boolean;
  partySize: number;
  mealPreference?: string;
  dietaryRestrictions?: string;
  plusOneName?: string;
  message?: string;
  guestEmail?: string;
  actorUserId?: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeOptional(value?: string): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export async function getAcceptedGuestCheckIn(guestId: string): Promise<RsvpCheckInPayload | null> {
  const payload = await getGuestCheckInPayload(guestId);
  if (!payload) return null;
  return {
    qrDataUrl: payload.qrDataUrl,
    fullName: payload.fullName,
    downloadUrl: weddingIdDownloadUrl(payload.guestCode),
  };
}

export async function submitRsvpForGuest(
  input: SubmitRsvpInput,
): Promise<{ ok: true; message: string; checkIn?: RsvpCheckInPayload } | { ok: false; error: string }> {
  const guest = await db.guest.findFirst({
    where: { id: input.guestId, weddingId: input.weddingId, deletedAt: null },
    include: { wedding: true },
  });
  if (!guest) return { ok: false, error: "Invitation not found." };

  const status = input.attending ? "ACCEPTED" : "DECLINED";
  // Party size is capped by the invitation: its pax, or 1 / 2 (plus-one) when pax is 0.
  const maxParty = maxPartySize(guest);
  const partySize = Math.min(maxParty, Math.max(1, input.partySize));
  const mealPreference = normalizeOptional(input.mealPreference);
  const dietaryRestrictions = normalizeOptional(input.dietaryRestrictions);
  const plusOneName = normalizeOptional(input.plusOneName);
  const message = normalizeOptional(input.message);
  const guestEmail = normalizeOptional(input.guestEmail);

  // A field the guest emptied (sent, but blank) must also be cleared on the guest
  // record — but only if the guest wrote it; the couple's own entries are kept.
  const clearsField = async (
    field: "dietaryRestrictions" | "plusOneName",
    submitted: string | undefined,
  ) => {
    const current = guest[field];
    if (!input.attending || submitted === undefined || submitted.trim() || !current) return false;
    const earlier = await db.rsvpResponse.findFirst({
      where: { weddingId: input.weddingId, guestId: input.guestId, [field]: current },
      select: { id: true },
    });
    return Boolean(earlier);
  };
  const clearDietary = await clearsField("dietaryRestrictions", input.dietaryRestrictions);
  const clearPlusOne = await clearsField("plusOneName", input.plusOneName);

  await db.$transaction([
    db.rsvpResponse.create({
      data: {
        weddingId: input.weddingId,
        guestId: input.guestId,
        status,
        attending: input.attending,
        partySize,
        mealPreference,
        dietaryRestrictions,
        plusOneName,
        message,
      },
    }),
    db.guest.update({
      where: { id: input.guestId },
      data: {
        rsvpStatus: status,
        invitationStatus: "SENT",
        email: guestEmail ?? guest.email,
        mealPreference: mealPreference ?? guest.mealPreference,
        dietaryRestrictions: dietaryRestrictions ?? (clearDietary ? null : guest.dietaryRestrictions),
        plusOneName: plusOneName ?? (clearPlusOne ? null : guest.plusOneName),
      },
    }),
    ...(input.attending ? [] : [db.seatAssignment.deleteMany({ where: { weddingId: input.weddingId, guestId: input.guestId } })]),
  ]);

  await logActivity({
    weddingId: input.weddingId,
    userId: input.actorUserId,
    action: "RSVP_SUBMIT",
    entityType: "Guest",
    entityId: input.guestId,
    summary: `${guest.firstName} ${guest.lastName} ${input.attending ? "accepted" : "declined"} the invitation`,
  });

  await createNotification({
    weddingId: input.weddingId,
    type: "RSVP_UPDATE",
    title: "New RSVP received",
    body: `${guest.firstName} ${guest.lastName} ${input.attending ? "is attending" : "declined"}.`,
    link: "/guests",
  });

  const emailSubject = `RSVP update: ${guest.firstName} ${guest.lastName}`;
  const emailBody = `
    <p><strong>Guest:</strong> ${escapeHtml(`${guest.firstName} ${guest.lastName}`)}</p>
    <p><strong>Status:</strong> ${status}</p>
    <p><strong>Party size:</strong> ${partySize}</p>
    <p><strong>Email:</strong> ${escapeHtml(guestEmail ?? guest.email ?? "Not provided")}</p>
    <p><strong>Meal preference:</strong> ${escapeHtml(mealPreference ?? "Not specified")}</p>
    <p><strong>Message:</strong> ${message ? escapeHtml(message).replace(/\r?\n/g, "<br/>") : "None"}</p>
    <p><strong>Wedding:</strong> ${escapeHtml(guest.wedding.title)}</p>
  `;

  const mailResult = await sendEmail({
    to: env.rsvpNotificationEmail,
    subject: emailSubject,
    html: baseEmailTemplate("New RSVP response", emailBody),
    text: `${guest.firstName} ${guest.lastName} responded ${status}. Party size: ${partySize}.`,
  });

  await db.emailDeliveryLog.create({
    data: {
      weddingId: input.weddingId,
      guestId: input.guestId,
      toEmail: env.rsvpNotificationEmail,
      subject: emailSubject,
      status: mailResult.ok ? "SENT" : "FAILED",
      error: mailResult.ok ? null : mailResult.error,
      sentAt: mailResult.ok ? new Date() : null,
    },
  });

  revalidatePath("/dashboard");
  revalidatePath("/guests");
  revalidatePath("/invitations");
  revalidatePath("/seating");
  revalidatePath("/check-in");

  let checkIn: RsvpCheckInPayload | undefined;
  if (input.attending) {
    const credential = await ensureGuestCheckInCredential(input.guestId);
    if (credential) {
      checkIn = {
        qrDataUrl: credential.qrDataUrl,
        fullName: credential.fullName,
        downloadUrl: weddingIdDownloadUrl(credential.guestCode),
      };
    }
  }

  return { ok: true, message: "Thank you! Your RSVP has been recorded.", checkIn };
}
