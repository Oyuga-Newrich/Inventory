import { WarehouseBoard } from "@/components/warehouse-board";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/session";

export default async function WarehousesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; view?: string }>;
}) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER"]);
  const params = await searchParams;
  const organizationId = user.organizationId;

  const [warehouses, serials, balances, vehicles] = await Promise.all([
    prisma.warehouse.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.serialUnit.findMany({
      where: { organizationId, status: { in: ["IN_STOCK", "ON_VEHICLE"] } },
      include: { product: true },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, quantity: { gt: 0 } },
      include: { product: true },
    }),
    prisma.vehicle.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  const boardWarehouses = warehouses.map((warehouse) => ({
    id: warehouse.id,
    name: warehouse.name,
    serials: serials
      .filter((serial) => serial.warehouseId === warehouse.id && serial.status === "IN_STOCK")
      .map((serial) => ({
        id: serial.id,
        serialNumber: serial.serialNumber,
        productId: serial.productId,
        productName: serial.product.name,
        sku: serial.product.sku,
      })),
    balances: balances
      .filter((balance) => balance.holderType === "WAREHOUSE" && balance.holderId === warehouse.id)
      .map((balance) => ({
        id: balance.id,
        productId: balance.productId,
        productName: balance.product.name,
        sku: balance.product.sku,
        quantity: balance.quantity,
        unit: balance.product.unit,
      })),
  }));

  const boardVehicles = vehicles.map((vehicle) => ({
    id: vehicle.id,
    name: vehicle.name,
    plate: vehicle.plate,
    serials: serials
      .filter((serial) => serial.status === "ON_VEHICLE" && serial.vehicleId === vehicle.id)
      .map((serial) => ({
        id: serial.id,
        serialNumber: serial.serialNumber,
        productName: serial.product.name,
      })),
    balances: balances
      .filter((balance) => balance.holderType === "VEHICLE" && balance.holderId === vehicle.id)
      .map((balance) => ({
        id: balance.id,
        productName: balance.product.name,
        quantity: balance.quantity,
        unit: balance.product.unit,
      })),
  }));

  return (
    <WarehouseBoard
      warehouses={boardWarehouses}
      vehicles={boardVehicles}
      initialView={params.view}
      isAdmin={user.role === "ADMIN"}
      canMove={user.role !== "NOC"}
      error={params.error}
      ok={params.ok}
    />
  );
}
