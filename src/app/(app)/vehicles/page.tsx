import { VehicleBoard } from "@/components/vehicle-board";
import { TechnicianVehicles } from "@/components/technician-vehicles";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { loadVehicleLogs } from "@/lib/vehicle-log";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; vehicle?: string; tab?: string; panel?: string; change?: string; take?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  if (user.role === "TECHNICIAN") {
    return <TechnicianVehicles error={params.error} ok={params.ok} change={params.change} take={params.take} />;
  }
  const organizationId = user.organizationId;
  const canAdd = user.role === "ADMIN" || user.role === "STOREKEEPER";
  const canAssign = canAdd;
  const canDelete = user.role === "ADMIN";
  const isTechnician = false;
  const canMove = user.role !== "NOC";

  const [vehicles, serials, balances, sites, warehouses, hotspots, openStays, recentStays, warehouseSerials, warehouseBalances] = await Promise.all([
    prisma.vehicle.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      include: {
        users: { where: { deactivated: false }, select: { id: true, name: true }, orderBy: { name: "asc" } },
        stays: { where: { endedAt: null }, select: { userId: true, userName: true, startedAt: true } },
      },
    }),
    prisma.serialUnit.findMany({
      where: {
        organizationId,
        status: { in: ["ON_VEHICLE", "TESTING"] },
        ...(isTechnician ? { vehicleId: user.activeVehicleId ?? "" } : {}),
      },
      include: { product: true },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: {
        organizationId,
        holderType: "VEHICLE",
        quantity: { gt: 0 },
        ...(isTechnician ? { holderId: user.activeVehicleId ?? "" } : {}),
      },
      include: { product: true },
    }),
    prisma.site.findMany({
      where: { organizationId },
      include: { customer: true },
      orderBy: { name: "asc" },
    }),
    prisma.warehouse.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.hotspot.findMany({ where: { organizationId, stolenAt: null }, orderBy: { name: "asc" } }),
    prisma.vehicleStay.findMany({
      where: { organizationId, endedAt: null },
      orderBy: { startedAt: "desc" },
    }),
    prisma.vehicleStay.findMany({
      where: { organizationId, endedAt: { not: null } },
      orderBy: { startedAt: "desc" },
      take: 200,
    }),
    prisma.serialUnit.findMany({
      where: { organizationId, status: "IN_STOCK", warehouseId: { not: null } },
      orderBy: { serialNumber: "asc" },
      select: { id: true, serialNumber: true, productId: true, warehouseId: true, product: { select: { name: true, unit: true } } },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, holderType: "WAREHOUSE", quantity: { gt: 0 } },
      include: { product: true },
    }),
  ]);

  const visible = isTechnician ? vehicles.filter((vehicle) => vehicle.id === user.activeVehicleId) : vehicles;
  const visibleIds = new Set(visible.map((vehicle) => vehicle.id));
  const logs = await loadVehicleLogs(organizationId, [...visibleIds]);
  const stayRows = [...openStays, ...recentStays]
    .filter((stay) => visibleIds.has(stay.vehicleId))
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  const plates = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle.plate]));

  return (
    <VehicleBoard
      vehicles={visible.map((vehicle) => ({
        id: vehicle.id,
        name: vehicle.name,
        plate: vehicle.plate,
        crew: vehicle.users.map((person) => ({
          id: person.id,
          name: person.name,
          since: vehicle.stays.find((stay) => stay.userId === person.id)?.startedAt.toISOString() ?? null,
        })),
        serials: serials
          .filter((serial) => serial.vehicleId === vehicle.id)
          .map((serial) => ({
            id: serial.id,
            serialNumber: serial.serialNumber,
            productId: serial.productId,
            productName: serial.product.name,
            unit: serial.product.unit || "units",
            testing: serial.status === "TESTING",
          })),
        balances: balances
          .filter((balance) => balance.holderId === vehicle.id)
          .map((balance) => ({
            id: balance.id,
            productId: balance.productId,
            productName: balance.product.name,
            unit: balance.product.unit,
            quantity: balance.quantity,
          })),
      }))}
      choices={vehicles.map((vehicle) => ({ id: vehicle.id, name: vehicle.name, plate: vehicle.plate }))}
      stays={stayRows.map((stay) => ({
        id: stay.id,
        vehicleId: stay.vehicleId,
        vehicleLabel: plates.get(stay.vehicleId) ?? "Vehicle",
        name: stay.userName,
        startedAt: stay.startedAt.toISOString(),
        endedAt: stay.endedAt?.toISOString() ?? null,
      }))}
      logs={Object.fromEntries(logs)}
      sites={sites.map((site) => ({ id: site.id, label: `${site.customer.name} — ${site.name}` }))}
      hotspots={hotspots.map((hotspot) => ({ id: hotspot.id, label: hotspot.name }))}
      warehouses={warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name }))}
      warehouseStock={[
        ...warehouseSerials.flatMap((serial) =>
          serial.warehouseId
            ? [{
                warehouseId: serial.warehouseId,
                productId: serial.productId,
                name: serial.product.name,
                unit: serial.product.unit || "units",
                tracking: "SERIAL" as const,
                quantity: 0,
                serial: { id: serial.id, serialNumber: serial.serialNumber },
              }]
            : [],
        ),
        ...warehouseBalances.map((balance) => ({
          warehouseId: balance.holderId,
          productId: balance.productId,
          name: balance.product.name,
          unit: balance.product.unit,
          tracking: "QUANTITY" as const,
          quantity: balance.quantity,
          serial: null,
        })),
      ]}
      canAdd={canAdd}
      canAssign={canAssign}
      canMove={canMove}
      canDelete={canDelete}
      isTechnician={isTechnician}
      hideQuantity={isTechnician}
      initialVehicle={params.vehicle}
      initialTab={params.tab}
      error={params.error}
      ok={params.ok}
    />
  );
}
