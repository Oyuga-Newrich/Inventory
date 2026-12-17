import { TeamBoard, type TeamMemberRow } from "@/components/team-board";
import { Flash } from "@/components/ui";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";

const DESCRIPTION =
  "Admins manage the company. NOC plans jobs and customers, can see stock, can add hotspots, and can record use straight from a warehouse, without receiving or dispatching it. Storekeepers receive stock and can add hotspots. Technicians choose a car for the day. Signing out leaves them in that car until they end the day and return it. They see only that car, use equipment from it when a visit was not scheduled, and note where it was used. They can also move gear to another car and add customers with an account number. Their name is stored on those movements.";

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["ADMIN"]);
  const params = await searchParams;
  const [members, activity, vehicles] = await Promise.all([
    prisma.user.findMany({
      where: { organizationId: user.organizationId },
      include: { activeVehicle: { select: { id: true, plate: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.movement.groupBy({
      by: ["actorId"],
      where: { organizationId: user.organizationId, actorId: { not: null } },
      _max: { createdAt: true },
    }),
    prisma.vehicle.findMany({
      where: { organizationId: user.organizationId },
      select: { id: true, name: true, plate: true },
      orderBy: { name: "asc" },
    }),
  ]);
  const lastActive = new Map(
    activity.flatMap((row) => (row.actorId && row._max.createdAt ? [[row.actorId, row._max.createdAt.toISOString()] as const] : [])),
  );
  const rows: TeamMemberRow[] = members.flatMap((member) => {
    if (member.role === "SYSTEM") return [];
    return [
      {
        id: member.id,
        name: member.name,
        nickname: member.nickname,
        email: member.email,
        role: member.role,
        vehicleId: member.activeVehicle?.id ?? null,
        vehicle: member.activeVehicle?.plate ?? null,
        deactivated: member.deactivated,
        lastActive: lastActive.get(member.id) ?? null,
        isYou: member.id === user.userId,
      },
    ];
  });

  return (
    <div>
      <Flash error={params.error} ok={params.ok} />
      <TeamBoard description={DESCRIPTION} members={rows} vehicles={vehicles} />
    </div>
  );
}
