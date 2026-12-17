import Link from "next/link";
import { ReceiveForm } from "@/components/receive-form";
import { Flash, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import { actorLabel } from "@/lib/labels";
import { requireRole } from "@/lib/session";

export default async function ReceivePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; product?: string }>;
}) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const params = await searchParams;
  const [products, warehouses, movements] = await Promise.all([
    prisma.product.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.warehouse.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.movement.findMany({
      where: { organizationId: user.organizationId, type: "RECEIVE" },
      orderBy: { createdAt: "desc" },
      take: 80,
      include: { product: true, actor: true },
    }),
  ]);
  const warehouseNames = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse.name]));
  const recent = groupReceives(movements).slice(0, 8).map((group) => ({
    id: `${group.at.toISOString()}-${group.warehouseId}`,
    when: receiveWhen(group.at),
    warehouse: warehouseNames.get(group.warehouseId) ?? "Warehouse",
    items: [...group.items.values()].map((item) => `${item.quantity} × ${item.name}`).join(", "),
    by: group.actorName,
  }));

  return (
    <div>
      <PageHeader
        title="Receive"
        description="Receive equipment into a warehouse. Choose the products in the delivery, then add every serial and bulk quantity."
      />
      <Flash error={params.error} ok={params.ok} />
      {products.length === 0 || warehouses.length === 0 ? (
        <p className="text-sm text-ink-soft">
          Add a product before receiving stock.{" "}
          {user.role === "ADMIN" ? (
            <Link href="/products" className="font-medium text-pine">
              Go to products
            </Link>
          ) : (
            "Ask an admin to add the catalog first."
          )}
        </p>
      ) : (
        <ReceiveForm
          products={products.map((product) => ({
            id: product.id,
            sku: product.sku,
            name: product.name,
            category: product.category,
            tracking: product.tracking,
            unit: product.unit,
          }))}
          warehouses={warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name }))}
          initialProductId={params.product}
        />
      )}
      <section className="mt-6 rounded-xl border border-line bg-card">
        <h2 className="border-b border-line px-4 py-3 text-sm font-medium">Recent receives</h2>
        {recent.length === 0 ? (
          <p className="px-4 py-6 text-sm text-ink-soft">No equipment has been received yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink-soft">
                <tr>
                  <th className="px-4 py-3 font-medium">When</th>
                  <th className="px-3 py-3 font-medium">Warehouse</th>
                  <th className="px-3 py-3 font-medium">Items</th>
                  <th className="px-3 py-3 font-medium">Received by</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((row) => (
                  <tr key={row.id} className="border-t border-line">
                    <td className="whitespace-nowrap px-4 py-3">{row.when}</td>
                    <td className="px-3 py-3">{row.warehouse}</td>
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

function groupReceives(
  movements: {
    createdAt: Date;
    quantity: number;
    note: string;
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
    warehouseId: string;
    actorId: string | null;
    actorName: string;
    note: string;
    items: Map<string, { name: string; quantity: number }>;
  }[] = [];
  for (const movement of movements) {
    const actorName = actorLabel(movement.actor, movement.actorName);
    const warehouseId = movement.toHolderId ?? "";
    const last = groups.at(-1);
    const same =
      last &&
      last.warehouseId === warehouseId &&
      last.actorId === movement.actorId &&
      last.note === movement.note &&
      Math.abs(last.at.getTime() - movement.createdAt.getTime()) <= 2000;
    const group = same
      ? last
      : {
          at: movement.createdAt,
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

function receiveWhen(date: Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
