import Link from "next/link";
import type { MovementType } from "@prisma/client";
import { Card, Empty, Flash, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
import { MOVEMENT_LABEL, actorLabel, formatWhen, holderName } from "@/lib/labels";
import { requireUser } from "@/lib/session";

const FILTERS: { id: "ALL" | MovementType; label: string }[] = [
  { id: "ALL", label: "All" },
  { id: "RECEIVE", label: "Receive" },
  { id: "ISSUE", label: "Issue" },
  { id: "INSTALL", label: "Install" },
  { id: "UPGRADE", label: "Upgrade" },
  { id: "TEST", label: "Testing" },
  { id: "RETRIEVE", label: "Retrieve" },
  { id: "RETURN", label: "Return" },
  { id: "TRANSFER", label: "Transfer" },
  { id: "ADJUST", label: "Adjust" },
  { id: "RETIRE", label: "Retire" },
];

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; type?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const selected = FILTERS.some((filter) => filter.id === params.type) ? params.type : "ALL";
  const organizationId = user.organizationId;

  const [movements, warehouses, vehicles] = await Promise.all([
    prisma.movement.findMany({
      where: {
        organizationId,
        ...(selected && selected !== "ALL" ? { type: selected as MovementType } : {}),
        ...(user.role === "TECHNICIAN"
          ? {
              OR: [
                { fromHolderId: user.activeVehicleId ?? "" },
                { toHolderId: user.activeVehicleId ?? "" },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: {
        product: true,
        serial: true,
        actor: true,
        site: { include: { customer: true } },
        hotspot: true,
      },
    }),
    prisma.warehouse.findMany({ where: { organizationId } }),
    prisma.vehicle.findMany({ where: { organizationId } }),
  ]);

  const warehouseNames = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse.name]));
  const vehicleNames = new Map(vehicles.map((vehicle) => [vehicle.id, `${vehicle.name} · ${vehicle.plate}`]));

  return (
    <div>
      <PageHeader
        title="History"
        description={
          user.role === "TECHNICIAN"
            ? user.activeVehicleLabel
              ? `Movements for ${user.activeVehicleLabel}. The By column is the person accountable for that movement.`
              : "Choose the car you are in to see its movements."
            : "Every stock change for this company. The By column is the person accountable for that movement."
        }
      />
      <Flash error={params.error} ok={params.ok} />
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((filter) => (
          <Link
            key={filter.id}
            href={filter.id === "ALL" ? "/history" : `/history?type=${filter.id}`}
            className={`shrink-0 rounded-full px-3 py-2 text-sm ${
              selected === filter.id ? "bg-pine text-white" : "border border-line bg-card text-ink"
            }`}
          >
            {filter.label}
          </Link>
        ))}
      </div>
      <Card>
        {movements.length === 0 ? (
          <Empty>No movements match this filter.</Empty>
        ) : (
          <>
          <ul className="grid gap-3 md:hidden">
            {movements.map((movement) => (
              <li key={movement.id} className="rounded-lg border border-line px-3 py-3 text-sm">
                <p className="font-medium">
                  {MOVEMENT_LABEL[movement.type]} · {movement.product.name}
                </p>
                {movement.serial ? (
                  <p className="mt-0.5 font-mono text-xs">{movement.serial.serialNumber}</p>
                ) : (
                  <p className="mt-0.5 text-ink-soft">Qty {movement.quantity}</p>
                )}
                <p className="mt-2 text-ink-soft">
                  {holderName(movement.fromHolderType, movement.fromHolderId, warehouseNames, vehicleNames)} →{" "}
                  {holderName(movement.toHolderType, movement.toHolderId, warehouseNames, vehicleNames)}
                </p>
                {movement.site ? (
                  <p className="mt-1 text-ink-soft">
                    {movement.site.customer.name} — {movement.site.name}
                  </p>
                ) : movement.hotspot ? (
                  <p className="mt-1 text-ink-soft">{movement.hotspot.name}</p>
                ) : null}
                {movement.note ? <p className="mt-1 text-ink-soft">{movement.note}</p> : null}
                <p className="mt-2 text-xs text-ink-soft">
                  {formatWhen(movement.createdAt)} · {actorLabel(movement.actor, movement.actorName)}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink-soft">
                <tr>
                  <th className="py-2 font-medium">When</th>
                  <th className="py-2 font-medium">Type</th>
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 font-medium">Qty</th>
                  <th className="py-2 font-medium">From</th>
                  <th className="py-2 font-medium">To</th>
                  <th className="py-2 font-medium">Site</th>
                  <th className="py-2 font-medium">By</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id} className="border-t border-line align-top">
                    <td className="py-2 whitespace-nowrap">{formatWhen(movement.createdAt)}</td>
                    <td className="py-2">{MOVEMENT_LABEL[movement.type]}</td>
                    <td className="py-2">
                      {movement.product.name}
                      {movement.serial ? (
                        <span className="mt-0.5 block font-mono text-xs">{movement.serial.serialNumber}</span>
                      ) : null}
                      {movement.note ? <span className="mt-0.5 block text-xs text-ink-soft">{movement.note}</span> : null}
                    </td>
                    <td className="py-2">{movement.quantity}</td>
                    <td className="py-2">
                      {holderName(movement.fromHolderType, movement.fromHolderId, warehouseNames, vehicleNames)}
                    </td>
                    <td className="py-2">
                      {holderName(movement.toHolderType, movement.toHolderId, warehouseNames, vehicleNames)}
                    </td>
                    <td className="py-2">
                      {movement.site
                        ? `${movement.site.customer.name} — ${movement.site.name}`
                        : movement.hotspot
                          ? movement.hotspot.name
                          : "—"}
                    </td>
                    <td className="py-2">{actorLabel(movement.actor, movement.actorName)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Card>
    </div>
  );
}
