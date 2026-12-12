import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { openVehicleJob } from "@/lib/crew";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const pathname = (await headers()).get("x-pathname") ?? "";
  if (user.role === "SYSTEM" && !pathname.startsWith("/system")) {
    redirect("/system");
  }
  const choosingCar = pathname === "/vehicles" || pathname === "/settings";
  if (user.role === "TECHNICIAN" && !user.activeVehicleId && !choosingCar) {
    redirect("/vehicles");
  }
  const crewJob =
    user.role === "TECHNICIAN" && user.activeVehicleId
      ? await openVehicleJob(user.organizationId, user.activeVehicleId)
      : null;
  if (crewJob && pathname !== "/schedule") {
    redirect("/schedule");
  }
  return <Shell user={user} lockToJob={Boolean(crewJob)}>{children}</Shell>;
}
