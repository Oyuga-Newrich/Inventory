import Link from "next/link";
import { IssueForm } from "@/components/issue-form";
import { Card, Flash, PageHeader } from "@/components/ui";
import { prisma } from "@/lib/db";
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
  const [products, warehouses, vehicles, serials, balances] = await Promise.all([
    prisma.product.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.warehouse.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.vehicle.findMany({
      where: {
        organizationId,
        ...(isTechnician ? { id: user.activeVehicleId ?? "" } : {}),
      },
      orderBy: { name: "asc" },
    }),
    prisma.serialUnit.findMany({
      where: { organizationId, status: "IN_STOCK" },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, holderType: "WAREHOUSE" },
    }),
  ]);
  const stockedProductIds = new Set([
    ...serials.map((serial) => serial.productId),
    ...balances.filter((balance) => balance.quantity > 0).map((balance) => balance.productId),
  ]);
  const visibleProducts = isTechnician ? products.filter((product) => stockedProductIds.has(product.id)) : products;

  return (
    <div>
      <PageHeader
        title="Issue"
        description="Load warehouse stock onto a vehicle. The signed-in person is recorded as the one who moved it."
      />
      <Flash error={params.error} ok={params.ok} />
      <Card>
        {isTechnician && !user.activeVehicleId ? (
          <p className="text-sm text-ink-soft">
            <Link href="/vehicles" className="font-medium text-pine">
              Choose the car you are in today
            </Link>{" "}
            before loading equipment onto it.
          </p>
        ) : visibleProducts.length === 0 ? (
          <p className="text-sm text-ink-soft">
            {isTechnician ? "No products are available to issue right now." : "Add a product and receive it before issuing."}
          </p>
        ) : (
          <IssueForm
            lockVehicle={isTechnician}
            showQuantities={!isTechnician}
            products={visibleProducts.map((product) => ({
              id: product.id,
              sku: product.sku,
              name: product.name,
              tracking: product.tracking,
              unit: product.unit,
            }))}
            warehouses={warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name }))}
            vehicles={vehicles.map((vehicle) => ({ id: vehicle.id, name: vehicle.name, plate: vehicle.plate }))}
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
      </Card>
    </div>
  );
}
