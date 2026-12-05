import "server-only";

import type { Prisma } from "@prisma/client";

import { db } from "@/lib/db";
import type { GuestFilter } from "@/features/guests/schemas";
import { guestHeadcount } from "@/features/guests/pax";

export async function listGuests(weddingId: string, filter: GuestFilter) {
  const where: Prisma.GuestWhereInput = {
    weddingId,
    deletedAt: null,
    ...(filter.side ? { side: filter.side } : {}),
    ...(filter.rsvpStatus ? { rsvpStatus: filter.rsvpStatus } : {}),
    ...(filter.q
      ? {
          OR: [
            { firstName: { contains: filter.q, mode: "insensitive" } },
            { lastName: { contains: filter.q, mode: "insensitive" } },
            { email: { contains: filter.q, mode: "insensitive" } },
            { preferredName: { contains: filter.q, mode: "insensitive" } },
            { facebookLink: { contains: filter.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const order = filter.sortOrder ?? "asc";
  const orderBy: Prisma.GuestOrderByWithRelationInput[] = (() => {
    switch (filter.sortBy) {
      case "title":
        return [{ title: order }, { lastName: "asc" }, { firstName: "asc" }];
      case "side":
        return [{ side: order }, { lastName: "asc" }, { firstName: "asc" }];
      case "group":
        return [{ group: { name: order } }, { lastName: "asc" }, { firstName: "asc" }];
      case "rsvpStatus":
        return [{ rsvpStatus: order }, { lastName: "asc" }, { firstName: "asc" }];
      case "invitationStatus":
        return [{ invitationStatus: order }, { lastName: "asc" }, { firstName: "asc" }];
      case "facebook":
        return [{ facebookLink: order }, { lastName: "asc" }, { firstName: "asc" }];
      case "pax":
        return [{ pax: order }, { firstName: "asc" }, { lastName: "asc" }];
      case "name":
      default:
        return [{ firstName: order }, { lastName: order }];
    }
  })();

  const [items, total] = await Promise.all([
    db.guest.findMany({
      where,
      orderBy,
      skip: (filter.page - 1) * filter.pageSize,
      take: filter.pageSize,
      include: { group: { select: { id: true, name: true } } },
    }),
    db.guest.count({ where }),
  ]);

  return {
    items,
    total,
    page: filter.page,
    pageSize: filter.pageSize,
    totalPages: Math.max(1, Math.ceil(total / filter.pageSize)),
  };
}

export async function getGuestStats(weddingId: string) {
  const [total, accepted, declined, pending, invited, seats] = await Promise.all([
    db.guest.count({ where: { weddingId, deletedAt: null } }),
    db.guest.count({ where: { weddingId, deletedAt: null, rsvpStatus: "ACCEPTED" } }),
    db.guest.count({ where: { weddingId, deletedAt: null, rsvpStatus: "DECLINED" } }),
    db.guest.count({ where: { weddingId, deletedAt: null, rsvpStatus: "PENDING" } }),
    db.guest.count({ where: { weddingId, deletedAt: null, invitationStatus: { not: "NOT_SENT" } } }),
    db.guest.findMany({
      where: { weddingId, deletedAt: null },
      select: { pax: true, plusOneName: true, rsvpStatus: true },
    }),
  ]);

  // Headcount = seats per invitation (pax, or 1 / 2 with a plus-one when pax is 0).
  const pax = { total: 0, accepted: 0, declined: 0, pending: 0 };
  for (const guest of seats) {
    const size = guestHeadcount(guest);
    pax.total += size;
    if (guest.rsvpStatus === "ACCEPTED") pax.accepted += size;
    else if (guest.rsvpStatus === "DECLINED") pax.declined += size;
    else if (guest.rsvpStatus === "PENDING") pax.pending += size;
  }

  return { total, accepted, declined, pending, invited, pax };
}

export async function listGuestGroups(weddingId: string) {
  return db.guestGroup.findMany({
    where: { weddingId, deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function exportGuests(weddingId: string) {
  return db.guest.findMany({
    where: { weddingId, deletedAt: null },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
}
