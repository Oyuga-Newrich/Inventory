import { ProductBoard, type ProductRow } from "@/components/product-board";
import { Flash } from "@/components/ui";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { settingValues } from "@/lib/settings";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const isTechnician = user.role === "TECHNICIAN";
  const [catalog, quantityOnHand, serialOnHand] = await Promise.all([
    prisma.product.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { name: "asc" },
    }),
    prisma.stockBalance.groupBy({
      by: ["productId"],
      where: { organizationId: user.organizationId },
      _sum: { quantity: true },
    }),
    prisma.serialUnit.groupBy({
      by: ["productId"],
      where: { organizationId: user.organizationId, status: { in: ["IN_STOCK", "ON_VEHICLE", "TESTING"] } },
      _count: { _all: true },
    }),
  ]);
  const onHand = new Map<string, number>([
    ...quantityOnHand.map((row) => [row.productId, row._sum.quantity ?? 0] as const),
    ...serialOnHand.map((row) => [row.productId, row._count._all] as const),
  ]);
  const availableIds = isTechnician ? await availableProductIds(user.organizationId, user.activeVehicleId) : null;
  const products: ProductRow[] = (availableIds ? catalog.filter((product) => availableIds.has(product.id)) : catalog).map(
    (product) => ({
      id: product.id,
      sku: product.sku,
      name: product.name,
      category: product.category,
      unit: product.unit,
      reorderLevel: product.reorderLevel,
      onHand: onHand.get(product.id) ?? 0,
      tracking: product.tracking,
    }),
  );
  const [categories, units] = await Promise.all([
    settingValues(user.organizationId, "CATEGORY"),
    settingValues(user.organizationId, "UNIT"),
  ]);

  return (
    <div>
      <Flash error={params.error} ok={params.ok} />
      <ProductBoard
        description={
          isTechnician
            ? "Products that are available to you. Stock counts stay with the store."
            : "Serialized gear is one record per device. Bulk items, such as cable, are tracked by quantity."
        }
        products={products}
        canManage={user.role === "ADMIN"}
        showOnHand={!isTechnician}
        categories={categories}
        units={units}
        emptyLabel={
          isTechnician && catalog.length > 0 ? "No products are available right now." : "No products yet."
        }
      />
    </div>
  );
}

async function availableProductIds(organizationId: string, vehicleId: string | null) {
  const [serials, balances] = await Promise.all([
    prisma.serialUnit.findMany({
      where: {
        organizationId,
        OR: [{ status: "IN_STOCK" }, { status: "ON_VEHICLE", vehicleId: vehicleId ?? "" }],
      },
      select: { productId: true },
      distinct: ["productId"],
    }),
    prisma.stockBalance.findMany({
      where: {
        organizationId,
        quantity: { gt: 0 },
        OR: [{ holderType: "WAREHOUSE" }, { holderType: "VEHICLE", holderId: vehicleId ?? "" }],
      },
      select: { productId: true },
    }),
  ]);
  return new Set([...serials.map((serial) => serial.productId), ...balances.map((balance) => balance.productId)]);
}
