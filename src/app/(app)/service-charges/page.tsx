import Link from "next/link";
import { PriceCalculator } from "@/components/price-calculator";
import { Empty, PageHeader } from "@/components/ui";
import { loadWorkPrices } from "@/lib/price-list";
import { canManagePrices } from "@/lib/prices";
import { requireUser } from "@/lib/session";

export default async function ServiceChargesPage() {
  const user = await requireUser();
  const prices = await loadWorkPrices(user.organizationId);
  const manage = canManagePrices(user.role);
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-x-4">
        <PageHeader title="Service charges" description="Look up what each type of work costs and work out a quote for the client." />
        {manage ? (
          <Link href="/settings" className="mb-4 inline-flex min-h-11 items-center rounded-md border border-line bg-card px-4 text-sm font-medium">
            Edit service charges
          </Link>
        ) : null}
      </div>
      {prices.length === 0 ? (
        <Empty>{manage ? "No service charges yet. Add them in Settings." : "The office has not added any service charges yet."}</Empty>
      ) : (
        <PriceCalculator prices={prices} canSchedule={user.role === "ADMIN" || user.role === "NOC" || user.role === "STOREKEEPER"} />
      )}
    </div>
  );
}
