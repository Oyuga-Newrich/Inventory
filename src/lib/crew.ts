import { prisma } from "@/lib/db";

export function openVehicleJob(organizationId: string, vehicleId: string | null) {
  if (!vehicleId) return Promise.resolve(null);
  return prisma.job.findFirst({
    where: { organizationId, vehicleId, status: "ON_SITE" },
    select: { id: true },
  });
}

/** True when the job is on this technician's car, or its assignee is riding in that car. */
export async function sharesCrewJob(
  user: { organizationId: string; activeVehicleId: string | null },
  job: { status: string; vehicleId: string | null; assigneeId: string | null },
) {
  const vehicleId = user.activeVehicleId;
  if (!vehicleId) return false;
  if (job.vehicleId === vehicleId) return true;
  if (!job.assigneeId) return false;
  if (job.status === "ON_SITE") return false;
  const assignee = await prisma.user.findFirst({
    where: {
      id: job.assigneeId,
      organizationId: user.organizationId,
      activeVehicleId: vehicleId,
      role: "TECHNICIAN",
      deactivated: false,
    },
    select: { id: true },
  });
  return Boolean(assignee);
}
