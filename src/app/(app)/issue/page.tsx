import Link from "next/link";
import { IssueForm } from "@/components/issue-form";
import { Flash, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import { actorLabel } from "@/lib/labels";
import { requireRole } from "@/lib/session";

export default async function IssuePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const params = await searchParams;
  const organizationId = user.organizationId;
  const isTechnician = user.role === "TECHNICIAN";
  const [products, warehouses, vehicles, serials, balances, movements] = await Promise.all([
    prisma.product.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.warehouse.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.vehicle.findMany({
      where: { organizationId, ...(isTechnician ? { id: user.activeVehicleId ?? "" } : {}) },
      include: { users: { where: { role: "TECHNICIAN", deactivated: false }, select: { name: true }, orderBy: { name: "asc" } } },
      orderBy: { name: "asc" },
    }),
    prisma.serialUnit.findMany({
      where: { organizationId, status: "IN_STOCK", warehouseId: { not: null } },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, holderType: "WAREHOUSE", quantity: { gt: 0 } },
    }),
    prisma.movement.findMany({
      where: {
        organizationId,
        type: "ISSUE",
        ...(isTechnician ? { toHolderId: user.activeVehicleId ?? "" } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 80,
      include: { product: true, actor: true },
    }),
  ]);

  const warehouseNames = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse.name]));
  const vehicleNames = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle.plate || vehicle.name]));
  const recent = groupIssues(movements).slice(0, 8).map((group) => ({
    id: `${group.at.toISOString()}-${group.vehicleId}`,
    when: issueWhen(group.at),
    vehicle: vehicleNames.get(group.vehicleId) ?? "Vehicle",
    from: warehouseNames.get(group.warehouseId) ?? "Warehouse",
    items: [...group.items.values()].map((item) => `${item.quantity} × ${item.name}`).join(", "),
    by: group.actorName,
  }));

  return (
    <div>
      <PageHeader
        title="Dispatch"
        description="Choose the products, then load them from a warehouse onto a vehicle. You can start from a category if you do not know the product name."
      />
      <Flash error={params.error} ok={params.ok} />
      {isTechnician && !user.activeVehicleId ? (
        <p className="text-sm text-ink-soft">
          <Link href="/vehicles" className="font-medium text-pine">
            Choose the car you are in today
          </Link>{" "}
          before loading equipment onto it.
        </p>
      ) : (
        <IssueForm
          lockVehicle={isTechnician}
          products={products.map((product) => ({
            id: product.id,
            sku: product.sku,
            name: product.name,
            category: product.category,
            tracking: product.tracking,
            unit: product.unit,
          }))}
          warehouses={warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name }))}
          vehicles={vehicles.map((vehicle) => ({
            id: vehicle.id,
            name: vehicle.name,
            plate: vehicle.plate,
            crew: vehicle.users.map((person) => person.name).join(", "),
          }))}
          serials={serials.flatMap((serial) =>
            serial.warehouseId
              ? [{ id: serial.id, serialNumber: serial.serialNumber, productId: serial.productId, warehouseId: serial.warehouseId }]
              : [],
          )}
          balances={balances.map((balance) => ({
            productId: balance.productId,
            warehouseId: balance.holderId,
            quantity: balance.quantity,
          }))}
        />
      )}
      <section className="mt-6 rounded-xl border border-line bg-card">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium">Recent dispatches</h2>
        {recent.length === 0 ? (
          <p className="px-4 py-6 text-sm text-ink-soft">No equipment has been dispatched yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink-soft">
                <tr>
                  <th className="px-4 py-3 font-medium">When</th>
                  <th className="px-3 py-3 font-medium">Vehicle</th>
                  <th className="px-3 py-3 font-medium">From</th>
                  <th className="px-3 py-3 font-medium">Items</th>
                  <th className="px-3 py-3 font-medium">Dispatched by</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((row) => (
                  <tr key={row.id} className="border-t border-line">
                    <td className="whitespace-nowrap px-4 py-3">{row.when}</td>
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{row.vehicle}</td>
                    <td className="px-3 py-3">{row.from}</td>
                    <td className="px-3 py-3">{row.items}</td>
                    <td className="px-3 py-3">{row.by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function groupIssues(
  movements: {
    createdAt: Date;
    quantity: number;
    note: string;
    fromHolderId: string | null;
    toHolderId: string | null;
    actorId: string | null;
    actorName: string;
    productId: string;
    product: { name: string };
    actor: { name: string } | null;
  }[],
) {
  const groups: {
    at: Date;
    vehicleId: string;
    warehouseId: string;
    actorId: string | null;
    actorName: string;
    note: string;
    items: Map<string, { name: string; quantity: number }>;
  }[] = [];
  for (const movement of movements) {
    const actorName = actorLabel(movement.actor, movement.actorName);
    const vehicleId = movement.toHolderId ?? "";
    const warehouseId = movement.fromHolderId ?? "";
    const last = groups.at(-1);
    const same =
      last &&
      last.vehicleId === vehicleId &&
      last.warehouseId === warehouseId &&
      last.actorId === movement.actorId &&
      last.note === movement.note &&
      Math.abs(last.at.getTime() - movement.createdAt.getTime()) <= 2000;
    const group = same
      ? last
      : {
          at: movement.createdAt,
          vehicleId,
          warehouseId,
          actorId: movement.actorId,
          actorName,
          note: movement.note,
          items: new Map<string, { name: string; quantity: number }>(),
        };
    if (!same) groups.push(group);
    const item = group.items.get(movement.productId) ?? { name: movement.product.name, quantity: 0 };
    item.quantity += movement.quantity;
    group.items.set(movement.productId, item);
  }
  return groups;
}

function issueWhen(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
