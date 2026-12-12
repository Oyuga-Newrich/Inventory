import { logout } from "@/actions/auth";
import { Mark, Wordmark } from "@/components/logo";
import { SideNav } from "@/components/side-nav";
import { ThemeSwitch } from "@/components/theme-switch";
import type { Role } from "@/lib/auth-token";
import { ROLE_LABEL } from "@/lib/labels";
import type { CurrentUser } from "@/lib/session";

const NAV: { href: string; label: string; roles: Role[] }[] = [
  { href: "/dashboard", label: "Dashboard", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/vehicles", label: "Vehicles", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/products", label: "Products", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/warehouses", label: "Warehouses", roles: ["ADMIN", "STOREKEEPER"] },
  { href: "/receive", label: "Receive", roles: ["ADMIN", "STOREKEEPER"] },
  { href: "/issue", label: "Issue", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/customers", label: "Customers", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/schedule", label: "Jobs", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/installed", label: "Installed", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/hotspots", label: "Hotspots", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/returns", label: "Returns", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/history", label: "History", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/team", label: "Team", roles: ["ADMIN"] },
  { href: "/settings", label: "Settings", roles: ["ADMIN", "TECHNICIAN"] },
  { href: "/company", label: "Company", roles: ["ADMIN"] },
];

export function Shell({ user, lockToJob = false, children }: { user: CurrentUser; lockToJob?: boolean; children: React.ReactNode }) {
  const mustChooseCar = user.role === "TECHNICIAN" && !user.activeVehicleId;
  const items = lockToJob
    ? [{ href: "/schedule", label: "Jobs" }]
    : user.role === "SYSTEM"
    ? [{ href: "/system", label: "Companies" }]
    : mustChooseCar
    ? [{ href: "/settings", label: "Settings" }]
    : NAV.filter((item) => item.roles.includes(user.role)).map(({ href, label }) => ({
        href,
        label: user.role === "TECHNICIAN" && href === "/vehicles" ? "My car" : label,
      }));

  return (
    <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
      <aside className="sticky top-0 z-30 flex flex-col gap-3 bg-sidebar px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white md:h-screen md:gap-4 md:overflow-hidden md:px-3 md:py-5">
        <SideNav
          items={items}
          leading={
            <div className="flex min-w-0 items-center gap-2.5">
              <Mark size={48} />
              <div className="min-w-0">
                <p className="text-sm leading-none">
                  <Wordmark tone="light" />
                </p>
                <p className="mt-1 truncate text-xs text-white/60 md:hidden">
                  {ROLE_LABEL[user.role]} · {user.organizationName}
                </p>
                <p className="mt-1 hidden max-w-40 truncate text-xs text-white/60 md:block">{user.organizationName}</p>
              </div>
            </div>
          }
          trailing={
            <div className="grid gap-2 px-1 py-2">
              <ThemeSwitch />
              <form action={logout}>
                <button type="submit" className="w-full rounded-md px-2 py-2 text-left text-sm text-white/80">
                  Sign out
                </button>
              </form>
            </div>
          }
        />
        <div className="mt-auto hidden shrink-0 border-t border-white/10 pt-3 md:block">
          <ThemeSwitch />
          <p className="mt-3 px-1 text-sm font-medium">{user.name}</p>
          <p className="px-1 text-xs text-white/60">{ROLE_LABEL[user.role]}</p>
          <form action={logout} className="mt-2">
            <button type="submit" className="rounded-md px-1 text-sm text-white/80 hover:text-white">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0">
        <main className="mx-auto w-full max-w-6xl px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
