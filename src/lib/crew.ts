import { prisma } from "@/lib/db";

export function openVehicleJob(organizationId: string, vehicleId: string | null) {
  if (!vehicleId) return Promise.resolve(null);
  return prisma.job.findFirst({
    where: { organizationId, vehicleId, status: "ON_SITE" },
    select: { id: true },
  });
}
