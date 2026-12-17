import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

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
  return <Shell user={user}>{children}</Shell>;
}
