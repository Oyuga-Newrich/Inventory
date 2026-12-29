import { Mark, Wordmark } from "@/components/logo";
import { PushPrompt, PushToggle } from "@/components/push-toggle";
import { SideNav } from "@/components/side-nav";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeSwitch } from "@/components/theme-switch";
import type { Role } from "@/lib/auth-token";
import { ROLE_LABEL } from "@/lib/labels";
import { vapidPublicKey } from "@/lib/vapid";
import type { CurrentUser } from "@/lib/session";

const NAV: { href: string; label: string; group: string; roles: Role[] }[] = [
  { href: "/dashboard", label: "Dashboard", group: "Work", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/schedule", label: "Jobs", group: "Work", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/customers", label: "Customers", group: "Work", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/hotspots", label: "Hotspots", group: "Work", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/service-charges", label: "Service charges", group: "Work", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/products", label: "Products", group: "Stock", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/warehouses", label: "Warehouses", group: "Stock", roles: ["ADMIN", "NOC", "STOREKEEPER"] },
  { href: "/vehicles", label: "Vehicles", group: "Stock", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/receive", label: "Receive", group: "Stock", roles: ["ADMIN", "STOREKEEPER"] },
  { href: "/issue", label: "Dispatch", group: "Stock", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/returns", label: "Returns", group: "Stock", roles: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/installed", label: "Used", group: "Stock", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/history", label: "History", group: "Admin", roles: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { href: "/team", label: "Team", group: "Admin", roles: ["ADMIN"] },
  { href: "/settings", label: "Settings", group: "Admin", roles: ["ADMIN", "NOC"] },
  { href: "/company", label: "Company", group: "Admin", roles: ["ADMIN"] },
];

const TECH_NAV = [
  { href: "/dashboard", label: "My day" },
  { href: "/schedule", label: "Jobs" },
  { href: "/vehicles", label: "Equipment" },
  { href: "/service-charges", label: "Service charges" },
  { href: "/installed", label: "History" },
];

export function Shell({ user, children, wide = false }: { user: CurrentUser; children: React.ReactNode; wide?: boolean }) {
  const mustChooseCar = user.role === "TECHNICIAN" && !user.activeVehicleId;
  const technicianDay = user.role === "TECHNICIAN" && Boolean(user.activeVehicleId);
  const pushKey = user.role === "SYSTEM" ? null : vapidPublicKey();
  const items = user.role === "SYSTEM"
    ? [{ href: "/system", label: "Companies" }]
    : mustChooseCar
    ? []
    : technicianDay
    ? TECH_NAV
    : NAV.filter((item) => item.roles.includes(user.role)).map(({ href, label, group }) => ({ href, label, group }));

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
            <div>
              <ThemeSwitch />
              {pushKey !== null ? <PushToggle publicKey={pushKey} /> : null}
              <SignOutButton className="flex w-full touch-manipulation items-center gap-3 rounded-md px-3 py-3 text-left text-sm text-white/75 hover:bg-white/5 hover:text-white">
                <SignOutIcon />
                Sign out
              </SignOutButton>
            </div>
          }
        />
        <div className="mt-auto hidden shrink-0 border-t border-white/10 pt-3 md:block">
          <ThemeSwitch />
          {pushKey !== null ? <PushToggle publicKey={pushKey} /> : null}
          <p className="mt-3 px-1 text-sm font-medium">{user.name}</p>
          <p className="px-1 text-xs text-white/60">{ROLE_LABEL[user.role]}</p>
          <SignOutButton className="mt-2 flex items-center gap-2 rounded-md px-1 text-sm text-white/80 hover:text-white">
            <SignOutIcon />
            Sign out
          </SignOutButton>
        </div>
      </aside>
      <div className="min-w-0">
        <main className={`w-full px-4 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-6 md:py-8 ${wide ? "" : "mx-auto max-w-6xl md:px-8"}`}>
          {pushKey ? <PushPrompt publicKey={pushKey} /> : null}
          {children}
        </main>
      </div>
    </div>
  );
}

function SignOutIcon() {
  return (
    <svg viewBox="0 0 18 18" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
      <path d="M7 4.5H4.5v9H7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 9h6M12 6.5 14.5 9 12 11.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
