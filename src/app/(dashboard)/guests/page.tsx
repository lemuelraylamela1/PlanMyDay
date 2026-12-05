import type { Metadata } from "next";

import { getCurrentWedding } from "@/lib/wedding-context";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Users, CheckCircle2, XCircle, Clock } from "lucide-react";
import { listGuests, getGuestStats, listGuestGroups } from "@/features/guests/service";
import { guestFilterSchema } from "@/features/guests/schemas";
import { GuestsTable, type GuestRow } from "@/features/guests/components/guests-table";

export const metadata: Metadata = { title: "Guests" };

export default async function GuestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { wedding } = await getCurrentWedding();
  const sp = await searchParams;
  const requestedPageSize = Number(sp.pageSize ?? 10);
  const pageSize =
    requestedPageSize === 10 || requestedPageSize === 50 || requestedPageSize === 100
      ? requestedPageSize
      : 10;
  const filter = guestFilterSchema.parse({
    q: sp.q,
    side: sp.side,
    rsvpStatus: sp.rsvpStatus,
    sortBy: sp.sortBy,
    sortOrder: sp.sortOrder,
    page: sp.page ?? 1,
    pageSize,
  });

  const [{ items, total, page, totalPages }, stats, groups] = await Promise.all([
    listGuests(wedding.id, filter),
    getGuestStats(wedding.id),
    listGuestGroups(wedding.id),
  ]);

  const rows: GuestRow[] = items.map((g) => ({
    id: g.id,
    title: g.title,
    firstName: g.firstName,
    lastName: g.lastName,
    preferredName: g.preferredName,
    email: g.email,
    phone: g.phone,
    facebookLink: g.facebookLink,
    side: g.side,
    relationship: g.relationship,
    rsvpStatus: g.rsvpStatus,
    invitationStatus: g.invitationStatus === "NOT_SENT" ? "NOT_SENT" : "SENT",
    mealPreference: g.mealPreference,
    dietaryRestrictions: g.dietaryRestrictions,
    plusOneAllowed: g.plusOneAllowed,
    plusOneName: g.plusOneName,
    pax: g.pax,
    notes: g.notes,
    groupId: g.groupId,
    groupName: g.group?.name ?? null,
  }));

  return (
    <div className="space-y-6">
      <PageHeader title="Guests" description="Manage your guest list, RSVPs and invitations" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total pax"
          value={stats.pax.total}
          icon={Users}
          hint={`${stats.total} ${stats.total === 1 ? "invitation" : "invitations"}`}
        />
        <StatCard
          label="Accepted pax"
          value={stats.pax.accepted}
          icon={CheckCircle2}
          accent="success"
          hint={`${stats.accepted} ${stats.accepted === 1 ? "invitation" : "invitations"}`}
        />
        <StatCard
          label="Declined pax"
          value={stats.pax.declined}
          icon={XCircle}
          accent="destructive"
          hint={`${stats.declined} ${stats.declined === 1 ? "invitation" : "invitations"}`}
        />
        <StatCard
          label="Pending pax"
          value={stats.pax.pending}
          icon={Clock}
          accent="warning"
          hint={`${stats.pending} ${stats.pending === 1 ? "invitation" : "invitations"}`}
        />
      </div>

      <GuestsTable
        guests={rows}
        groups={groups}
        page={page}
        totalPages={totalPages}
        total={total}
        pageSize={filter.pageSize}
        filter={{
          q: filter.q,
          side: filter.side,
          rsvpStatus: filter.rsvpStatus,
          sortBy: filter.sortBy,
          sortOrder: filter.sortOrder,
          pageSize: filter.pageSize,
        }}
      />
    </div>
  );
}
