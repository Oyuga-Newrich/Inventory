import Link from "next/link";
import { returnVehicleAction } from "@/actions/stock";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { Card, Field, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";

export default async function ReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const params = await searchParams;
  const organizationId = user.organizationId;
  const isTechnician = user.role === "TECHNICIAN";

  const [vehicles, serials, balances, warehouses] = await Promise.all([
    prisma.vehicle.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.serialUnit.findMany({
      where: {
        organizationId,
        status: "ON_VEHICLE",
        ...(isTechnician ? { vehicleId: user.activeVehicleId ?? "" } : {}),
      },
      include: { product: true },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: {
        organizationId,
        holderType: "VEHICLE",
        ...(isTechnician ? { holderId: user.activeVehicleId ?? "" } : {}),
      },
      include: { product: true },
    }),
    prisma.warehouse.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
  ]);

  const visibleVehicles = isTechnician
    ? vehicles.filter((vehicle) => vehicle.id === user.activeVehicleId)
    : vehicles;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Returns"
        description="Send unused stock from a vehicle back to a warehouse. Your name is stored on the movement."
      />
      <p className="text-sm text-ink-soft">
        Equipment already used, including units with no customer, is on{" "}
        <Link href="/installed" className="font-medium text-pine">
          Used units
        </Link>
        .
      </p>
      <Flash error={params.error} ok={params.ok} />

      {isTechnician && !user.activeVehicleId ? (
        <p className="text-sm text-ink-soft">
          <Link href="/vehicles" className="font-medium text-pine">
            Choose the car you are in today
          </Link>{" "}
          before returning its equipment.
        </p>
      ) : null}

      {visibleVehicles.map((vehicle) => {
        const held = serials.filter((serial) => serial.vehicleId === vehicle.id);
        const qty = balances.filter((balance) => balance.holderId === vehicle.id);
        if (held.length === 0 && qty.length === 0) return null;
        return (
          <Card key={vehicle.id} title={`${vehicle.name} · ${vehicle.plate}`}>
            <form action={returnVehicleAction} className="grid gap-4">
              <input type="hidden" name="returnTo" value="/returns" />
              <input type="hidden" name="vehicleId" value={vehicle.id} />
              {held.map((serial) => (
                <label key={serial.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="serialId" value={serial.id} />
                  <span className="font-mono text-xs">{serial.serialNumber}</span>
                  <span>{serial.product.name}</span>
                </label>
              ))}
              {qty.map((balance) => (
                <label key={balance.id} className="grid gap-1 text-sm sm:grid-cols-[1fr_120px] sm:items-center">
                  <span>
                    {balance.product.name} ({balance.quantity} {balance.product.unit})
                  </span>
                  <input
                    name={`qty_${balance.productId}`}
                    type="number"
                    min={0}
                    max={balance.quantity}
                    className={inputClass}
                  />
                </label>
              ))}
              <Field label="Warehouse">
                <ChoiceField
                  name="warehouseId"
                  label="Warehouse"
                  defaultValue={warehouses[0]?.id ?? ""}
                  options={warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))}
                />
              </Field>
              <Field label="Note">
                <input name="note" className={inputClass} />
              </Field>
              <div>
                <SubmitButton tone="ghost">Return to warehouse</SubmitButton>
              </div>
            </form>
          </Card>
        );
      })}
    </div>
  );
}
