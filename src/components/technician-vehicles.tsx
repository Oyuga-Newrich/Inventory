import { TechnicianKit } from "@/components/technician-kit";
import { TechnicianStart } from "@/components/technician-start";
import { TechnicianTake } from "@/components/technician-take";
import { Flash } from "@/components/ui";
import { prisma } from "@/lib/db";
import { openVehicleJob } from "@/lib/crew";
import { requireUser } from "@/lib/session";

export async function TechnicianVehicles({
  error,
  ok,
  change,
  take,
}: {
  error?: string;
  ok?: string;
  change?: string;
  take?: string;
}) {
  const user = await requireUser();
  const organizationId = user.organizationId;
  const open = user.activeVehicleId ? await openVehicleJob(organizationId, user.activeVehicleId) : null;
  const starting = !user.activeVehicleId || (change === "1" && !open);

  if (starting) {
    const [vehicles, people, serials, balances] = await Promise.all([
      prisma.vehicle.findMany({
        where: { organizationId },
        orderBy: { name: "asc" },
        include: {
          users: { where: { deactivated: false, role: "TECHNICIAN" }, select: { id: true, name: true, nickname: true }, orderBy: { name: "asc" } },
        },
      }),
      prisma.user.findMany({
        where: { organizationId, role: "TECHNICIAN", deactivated: false },
        select: { id: true, name: true, activeVehicleId: true, activeVehicle: { select: { plate: true } } },
        orderBy: { name: "asc" },
      }),
      prisma.serialUnit.groupBy({
        by: ["vehicleId", "productId"],
        where: { organizationId, status: "ON_VEHICLE", vehicleId: { not: null } },
        _count: { _all: true },
      }),
      prisma.stockBalance.findMany({
        where: { organizationId, holderType: "VEHICLE", quantity: { gt: 0 } },
        include: { product: { select: { unit: true } } },
      }),
    ]);
    return (
      <div>
        <Flash error={error} ok={ok} />
        <TechnicianStart
          selfId={user.userId}
          vehicles={vehicles.map((vehicle) => ({
            id: vehicle.id,
            name: vehicle.name,
            plate: vehicle.plate,
            crew: vehicle.users,
            aboard: aboardLabel(
              serials.filter((row) => row.vehicleId === vehicle.id).length,
              balances.filter((row) => row.holderId === vehicle.id),
            ),
          }))}
          people={people.map((person) => ({
            id: person.id,
            name: person.name,
            vehicleId: person.activeVehicleId,
            vehicleLabel: person.activeVehicle?.plate ?? "",
          }))}
        />
      </div>
    );
  }

  const vehicleId = user.activeVehicleId!;
  const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });
  if (!vehicle) {
    return <p className="text-sm text-ink-soft">The car you were in is no longer available. End the day and pick another.</p>;
  }

  const [serials, balances, warehouses, warehouseSerials, warehouseBalances, others] = await Promise.all([
    prisma.serialUnit.findMany({
      where: { organizationId, vehicleId, status: { in: ["ON_VEHICLE", "TESTING"] } },
      include: { product: true },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, holderType: "VEHICLE", holderId: vehicleId, quantity: { gt: 0 } },
      include: { product: true },
    }),
    prisma.warehouse.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.serialUnit.findMany({
      where: { organizationId, status: "IN_STOCK", warehouseId: { not: null } },
      include: { product: true },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, holderType: "WAREHOUSE", quantity: { gt: 0 } },
      include: { product: true },
    }),
    prisma.vehicle.findMany({
      where: { organizationId, id: { not: vehicleId } },
      select: { id: true, name: true, plate: true },
      orderBy: { name: "asc" },
    }),
  ]);

  if (take) {
    const job = take === "1" ? null : await prisma.job.findFirst({
      where: { id: take, organizationId },
      include: { items: { include: { product: true } } },
    });
    const rows = warehouseRows(warehouseSerials, warehouseBalances);
    return (
      <div>
        <Flash error={error} ok={ok} />
        <TechnicianTake
          plate={vehicle.plate}
          jobId={job?.id ?? ""}
          jobTitle={job?.title || ""}
          needs={(job?.items ?? []).map((item) => ({
            productId: item.productId,
            name: item.product.name,
            quantity: item.quantity,
          }))}
          warehouses={warehouses.map((item) => ({ id: item.id, name: item.name }))}
          rows={rows}
        />
      </div>
    );
  }

  const available = serials.filter((serial) => serial.status === "ON_VEHICLE");
  const lines = [
    ...groupSerials(available).map((line) => ({ name: line.name, detail: `${line.count} ${line.unit}` })),
    ...balances.map((row) => ({ name: row.product.name, detail: `${row.quantity} ${row.product.unit}` })),
  ].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div>
      <Flash error={error} ok={ok} />
      <TechnicianKit
        lines={lines}
        warehouses={warehouses.map((item) => ({ id: item.id, name: item.name }))}
        others={others}
        vehicle={{
          id: vehicle.id,
          name: vehicle.name,
          plate: vehicle.plate,
          serials: serials.map((serial) => ({
            id: serial.id,
            serialNumber: serial.serialNumber,
            productId: serial.productId,
            productName: serial.product.name,
            unit: serial.product.unit,
            testing: serial.status === "TESTING",
          })),
          balances: balances.map((row) => ({
            productId: row.productId,
            productName: row.product.name,
            unit: row.product.unit,
            quantity: row.quantity,
          })),
        }}
      />
    </div>
  );
}

function aboardLabel(
  productLines: number,
  balances: { quantity: number; product: { unit: string } }[],
) {
  const lines = productLines + balances.length;
  if (lines === 0) return "nothing on board";
  if (lines === 1 && balances.length === 1) return `${balances[0].quantity} ${balances[0].product.unit} on board`;
  if (lines === 1) return "1 product on board";
  return `${lines} products on board`;
}

function groupSerials(serials: { productId: string; product: { name: string; unit: string } }[]) {
  const map = new Map<string, { name: string; unit: string; count: number }>();
  for (const serial of serials) {
    const current = map.get(serial.productId) ?? { name: serial.product.name, unit: serial.product.unit, count: 0 };
    current.count += 1;
    map.set(serial.productId, current);
  }
  return [...map.values()];
}

function warehouseRows(
  serials: { id: string; serialNumber: string; warehouseId: string | null; productId: string; product: { name: string; unit: string; tracking: "SERIAL" | "QUANTITY" } }[],
  balances: { holderId: string; productId: string; quantity: number; product: { name: string; unit: string; tracking: "SERIAL" | "QUANTITY" } }[],
) {
  const rows: {
    warehouseId: string;
    productId: string;
    name: string;
    unit: string;
    tracking: "SERIAL" | "QUANTITY";
    available: number;
    serials: { id: string; serialNumber: string }[];
  }[] = [];
  const grouped = new Map<string, (typeof rows)[number]>();
  for (const serial of serials) {
    if (!serial.warehouseId) continue;
    const key = `${serial.warehouseId}:${serial.productId}`;
    const row = grouped.get(key) ?? {
      warehouseId: serial.warehouseId,
      productId: serial.productId,
      name: serial.product.name,
      unit: serial.product.unit,
      tracking: "SERIAL" as const,
      available: 0,
      serials: [],
    };
    row.serials.push({ id: serial.id, serialNumber: serial.serialNumber });
    row.available += 1;
    grouped.set(key, row);
  }
  for (const balance of balances) {
    if (balance.product.tracking !== "QUANTITY") continue;
    rows.push({
      warehouseId: balance.holderId,
      productId: balance.productId,
      name: balance.product.name,
      unit: balance.product.unit,
      tracking: "QUANTITY",
      available: balance.quantity,
      serials: [],
    });
  }
  return [...grouped.values(), ...rows].sort((a, b) => a.name.localeCompare(b.name));
}
