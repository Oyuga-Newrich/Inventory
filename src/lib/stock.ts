import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaClient;

async function warehouseInCompany(db: Db, organizationId: string, warehouseId: string) {
  const warehouse = await db.warehouse.findFirst({
    where: { id: warehouseId, organizationId },
  });
  if (!warehouse) throw new AppError("Choose a warehouse in your company");
  return warehouse;
}

async function vehicleInCompany(db: Db, organizationId: string, vehicleId: string) {
  const vehicle = await db.vehicle.findFirst({
    where: { id: vehicleId, organizationId },
  });
  if (!vehicle) throw new AppError("Choose a vehicle in your company");
  return vehicle;
}

async function serialsInCompany(db: Db, organizationId: string, serialIds: string[]) {
  if (serialIds.length === 0) throw new AppError("Select a unit");
  const units = await db.serialUnit.findMany({
    where: { id: { in: serialIds }, organizationId },
  });
  if (units.length !== new Set(serialIds).size) {
    throw new AppError("One of those serial numbers is not in your company");
  }
  return units;
}

async function productInCompany(db: Db, organizationId: string, productId: string) {
  const product = await db.product.findFirst({
    where: { id: productId, organizationId },
  });
  if (!product) throw new AppError("That product is not in your company");
  return product;
}

async function changeBalance(
  tx: Tx,
  input: {
    organizationId: string;
    productId: string;
    holderType: "WAREHOUSE" | "VEHICLE";
    holderId: string;
    delta: number;
  },
) {
  const where = {
    organizationId_productId_holderType_holderId: {
      organizationId: input.organizationId,
      productId: input.productId,
      holderType: input.holderType,
      holderId: input.holderId,
    },
  };
  const existing = await tx.stockBalance.findUnique({ where });
  const next = (existing?.quantity ?? 0) + input.delta;
  if (next < 0) throw new AppError("There is not enough stock for that move");
  if (!existing) {
    if (next === 0) return;
    await tx.stockBalance.create({
      data: {
        organizationId: input.organizationId,
        productId: input.productId,
        holderType: input.holderType,
        holderId: input.holderId,
        quantity: next,
      },
    });
    return;
  }
  if (next === 0) {
    await tx.stockBalance.delete({ where });
    return;
  }
  await tx.stockBalance.update({ where, data: { quantity: next } });
}

export async function receiveStock(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  warehouseId: string;
  serials: { productId: string; serialNumbers: string[] }[];
  quantities: { productId: string; quantity: number }[];
  note: string;
}): Promise<{ added: number; skipped: string[] }> {
  const serialCount = input.serials.reduce((sum, group) => sum + group.serialNumbers.length, 0);
  if (serialCount === 0 && input.quantities.length === 0) throw new AppError("Add at least one unit");
  if (serialCount > 200) throw new AppError("Receive up to 200 serial numbers at a time");

  return prisma.$transaction(async (tx) => {
    await warehouseInCompany(tx, input.organizationId, input.warehouseId);
    let added = 0;
    const skipped: string[] = [];

    for (const group of input.serials) {
      const product = await productInCompany(tx, input.organizationId, group.productId);
      if (product.tracking !== "SERIAL") throw new AppError(`${product.name} is tracked by quantity`);
      const existing = await tx.serialUnit.findMany({
        where: {
          organizationId: input.organizationId,
          productId: product.id,
          serialNumber: { in: group.serialNumbers },
        },
        select: { serialNumber: true },
      });
      const taken = new Set(existing.map((row) => row.serialNumber));
      for (const serialNumber of group.serialNumbers) {
        if (taken.has(serialNumber)) {
          skipped.push(serialNumber);
          continue;
        }
        const unit = await tx.serialUnit.create({
          data: {
            organizationId: input.organizationId,
            productId: product.id,
            serialNumber,
            status: "IN_STOCK",
            warehouseId: input.warehouseId,
          },
        });
        await tx.movement.create({
          data: {
            organizationId: input.organizationId,
            type: "RECEIVE",
            productId: product.id,
            serialUnitId: unit.id,
            quantity: 1,
            toHolderType: "WAREHOUSE",
            toHolderId: input.warehouseId,
            actorId: input.actorId,
            actorName: input.actorName,
            note: input.note,
          },
        });
        added += 1;
      }
    }

    for (const item of input.quantities) {
      const product = await productInCompany(tx, input.organizationId, item.productId);
      if (product.tracking !== "QUANTITY") throw new AppError(`${product.name} is tracked by serial number`);
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "WAREHOUSE",
        holderId: input.warehouseId,
        delta: item.quantity,
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "RECEIVE",
          productId: product.id,
          quantity: item.quantity,
          toHolderType: "WAREHOUSE",
          toHolderId: input.warehouseId,
          actorId: input.actorId,
          actorName: input.actorName,
          note: input.note,
        },
      });
      added += item.quantity;
    }

    return { added, skipped };
  });
}

export async function issueStock(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  warehouseId: string;
  vehicleId: string;
  serialIds: string[];
  quantities: { productId: string; quantity: number }[];
  note: string;
}) {
  if (input.serialIds.length === 0 && input.quantities.length === 0) {
    throw new AppError("Pick at least one item");
  }
  await prisma.$transaction(async (tx) => {
    await warehouseInCompany(tx, input.organizationId, input.warehouseId);
    await vehicleInCompany(tx, input.organizationId, input.vehicleId);

    if (input.serialIds.length > 0) {
      const units = await tx.serialUnit.findMany({
        where: { id: { in: input.serialIds }, organizationId: input.organizationId },
        include: { product: true },
      });
      if (units.length !== new Set(input.serialIds).size) {
        throw new AppError("One of those serial numbers is not in your company");
      }
      for (const unit of units) {
        if (unit.product.tracking !== "SERIAL") throw new AppError(`${unit.product.name} is not tracked by serial number`);
        if (unit.status !== "IN_STOCK" || unit.warehouseId !== input.warehouseId) {
          throw new AppError(`${unit.serialNumber} is not in that warehouse`);
        }
        await tx.serialUnit.update({
          where: { id: unit.id },
          data: { status: "ON_VEHICLE", warehouseId: null, vehicleId: input.vehicleId, siteId: null, hotspotId: null },
        });
        await tx.movement.create({
          data: {
            organizationId: input.organizationId,
            type: "ISSUE",
            productId: unit.productId,
            serialUnitId: unit.id,
            quantity: 1,
            fromHolderType: "WAREHOUSE",
            fromHolderId: input.warehouseId,
            toHolderType: "VEHICLE",
            toHolderId: input.vehicleId,
            actorId: input.actorId,
            actorName: input.actorName,
            note: input.note,
          },
        });
      }
    }

    for (const item of input.quantities) {
      const product = await productInCompany(tx, input.organizationId, item.productId);
      if (product.tracking !== "QUANTITY") throw new AppError(`${product.name} is tracked by serial number`);
      const balance = await tx.stockBalance.findUnique({
        where: {
          organizationId_productId_holderType_holderId: {
            organizationId: input.organizationId,
            productId: product.id,
            holderType: "WAREHOUSE",
            holderId: input.warehouseId,
          },
        },
      });
      if ((balance?.quantity ?? 0) < item.quantity) {
        throw new AppError(`Only ${balance?.quantity ?? 0} ${product.unit} of ${product.name} are in that warehouse`);
      }
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "WAREHOUSE",
        holderId: input.warehouseId,
        delta: -item.quantity,
      });
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "VEHICLE",
        holderId: input.vehicleId,
        delta: item.quantity,
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "ISSUE",
          productId: product.id,
          quantity: item.quantity,
          fromHolderType: "WAREHOUSE",
          fromHolderId: input.warehouseId,
          toHolderType: "VEHICLE",
          toHolderId: input.vehicleId,
          actorId: input.actorId,
          actorName: input.actorName,
          note: input.note,
        },
      });
    }
  });
}

export async function installStock(input: {
  organizationId: string;
  actorId: string;
  vehicleId: string;
  siteId: string;
  serialIds: string[];
  quantities: { productId: string; quantity: number }[];
  note: string;
}) {
  if (input.serialIds.length === 0 && input.quantities.length === 0) {
    throw new AppError("Select equipment or a quantity to install");
  }

  await prisma.$transaction(async (tx) => {
    const site = await tx.site.findFirst({
      where: { id: input.siteId, organizationId: input.organizationId },
    });
    if (!site) throw new AppError("Choose a customer site in your company");
    const vehicle = await vehicleInCompany(tx, input.organizationId, input.vehicleId);

    if (input.serialIds.length > 0) {
      const units = await tx.serialUnit.findMany({
        where: { id: { in: input.serialIds }, organizationId: input.organizationId },
      });
      if (units.length !== input.serialIds.length) {
        throw new AppError("One of those serial numbers is not in your company");
      }
      for (const unit of units) {
        if (unit.status !== "ON_VEHICLE" || unit.vehicleId !== vehicle.id) {
          throw new AppError(`${unit.serialNumber} is not on that vehicle`);
        }
        await tx.serialUnit.update({
          where: { id: unit.id },
          data: { status: "INSTALLED", vehicleId: null, warehouseId: null, siteId: site.id, hotspotId: null },
        });
        await tx.movement.create({
          data: {
            organizationId: input.organizationId,
            type: "INSTALL",
            productId: unit.productId,
            serialUnitId: unit.id,
            quantity: 1,
            fromHolderType: "VEHICLE",
            fromHolderId: vehicle.id,
            siteId: site.id,
            actorId: input.actorId,
            note: input.note,
          },
        });
      }
    }

    for (const item of input.quantities) {
      const product = await productInCompany(tx, input.organizationId, item.productId);
      if (product.tracking !== "QUANTITY") {
        throw new AppError(`${product.name} is tracked by serial number`);
      }
      const balance = await tx.stockBalance.findUnique({
        where: {
          organizationId_productId_holderType_holderId: {
            organizationId: input.organizationId,
            productId: product.id,
            holderType: "VEHICLE",
            holderId: vehicle.id,
          },
        },
      });
      if ((balance?.quantity ?? 0) < item.quantity) {
        throw new AppError(`That vehicle only has ${balance?.quantity ?? 0} ${product.unit} of ${product.name}`);
      }
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "VEHICLE",
        holderId: vehicle.id,
        delta: -item.quantity,
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "INSTALL",
          productId: product.id,
          quantity: item.quantity,
          fromHolderType: "VEHICLE",
          fromHolderId: vehicle.id,
          siteId: site.id,
          actorId: input.actorId,
          note: input.note,
        },
      });
    }
  });
}

export async function takeForTesting(input: {
  organizationId: string;
  actorId: string;
  vehicleId: string;
  serialIds: string[];
  note: string;
}) {
  await prisma.$transaction(async (tx) => {
    const vehicle = await vehicleInCompany(tx, input.organizationId, input.vehicleId);
    const units = await serialsInCompany(tx, input.organizationId, input.serialIds);
    for (const unit of units) {
      if (unit.status !== "ON_VEHICLE" || unit.vehicleId !== vehicle.id) {
        throw new AppError(`${unit.serialNumber} is not available on that vehicle`);
      }
      await tx.serialUnit.update({
        where: { id: unit.id },
        data: { status: "TESTING" },
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "TEST",
          productId: unit.productId,
          serialUnitId: unit.id,
          quantity: 1,
          fromHolderType: "VEHICLE",
          fromHolderId: vehicle.id,
          toHolderType: "VEHICLE",
          toHolderId: vehicle.id,
          actorId: input.actorId,
          note: input.note || "Taken for testing",
        },
      });
    }
  });
}

export async function finishTesting(input: {
  organizationId: string;
  actorId: string;
  vehicleId: string;
  serialIds: string[];
  note: string;
}) {
  await prisma.$transaction(async (tx) => {
    const vehicle = await vehicleInCompany(tx, input.organizationId, input.vehicleId);
    const units = await serialsInCompany(tx, input.organizationId, input.serialIds);
    for (const unit of units) {
      if (unit.status !== "TESTING" || unit.vehicleId !== vehicle.id) {
        throw new AppError(`${unit.serialNumber} is not out for testing on that vehicle`);
      }
      await tx.serialUnit.update({
        where: { id: unit.id },
        data: { status: "ON_VEHICLE" },
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "TEST",
          productId: unit.productId,
          serialUnitId: unit.id,
          quantity: 1,
          fromHolderType: "VEHICLE",
          fromHolderId: vehicle.id,
          toHolderType: "VEHICLE",
          toHolderId: vehicle.id,
          actorId: input.actorId,
          note: input.note || "Testing finished",
        },
      });
    }
  });
}

export async function installHotspot(input: {
  organizationId: string;
  actorId: string;
  vehicleId: string;
  hotspotId: string;
  serialIds: string[];
  note: string;
}) {
  await prisma.$transaction(async (tx) => {
    const vehicle = await vehicleInCompany(tx, input.organizationId, input.vehicleId);
    const hotspot = await tx.hotspot.findFirst({
      where: { id: input.hotspotId, organizationId: input.organizationId },
    });
    if (!hotspot) throw new AppError("Choose a hotspot in your company");
    if (hotspot.stolenAt) throw new AppError("That hotspot was stolen. Choose another place.");
    const units = await serialsInCompany(tx, input.organizationId, input.serialIds);
    for (const unit of units) {
      if (unit.status !== "ON_VEHICLE" || unit.vehicleId !== vehicle.id) {
        throw new AppError(`${unit.serialNumber} is not available on that vehicle`);
      }
      await tx.serialUnit.update({
        where: { id: unit.id },
        data: { status: "HOTSPOT", vehicleId: null, warehouseId: null, siteId: null, hotspotId: hotspot.id },
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "INSTALL",
          productId: unit.productId,
          serialUnitId: unit.id,
          quantity: 1,
          fromHolderType: "VEHICLE",
          fromHolderId: vehicle.id,
          hotspotId: hotspot.id,
          actorId: input.actorId,
          note: input.note,
        },
      });
    }
  });
}

/** Office staff install a serial at a hotspot straight from a warehouse. */
export async function installHotspotFromWarehouse(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  warehouseId: string;
  hotspotId: string;
  serialIds: string[];
  note: string;
}) {
  if (input.serialIds.length === 0) throw new AppError("Select a unit to install");
  await prisma.$transaction(async (tx) => {
    const warehouse = await warehouseInCompany(tx, input.organizationId, input.warehouseId);
    const hotspot = await tx.hotspot.findFirst({
      where: { id: input.hotspotId, organizationId: input.organizationId },
    });
    if (!hotspot) throw new AppError("Choose a hotspot in your company");
    if (hotspot.stolenAt) throw new AppError("That hotspot was stolen. Choose another place.");
    const units = await serialsInCompany(tx, input.organizationId, input.serialIds);
    for (const unit of units) {
      if (unit.status !== "IN_STOCK" || unit.warehouseId !== warehouse.id) {
        throw new AppError(`${unit.serialNumber} is not in that warehouse`);
      }
      await tx.serialUnit.update({
        where: { id: unit.id },
        data: { status: "HOTSPOT", vehicleId: null, warehouseId: null, siteId: null, hotspotId: hotspot.id },
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "INSTALL",
          productId: unit.productId,
          serialUnitId: unit.id,
          quantity: 1,
          fromHolderType: "WAREHOUSE",
          fromHolderId: warehouse.id,
          hotspotId: hotspot.id,
          actorId: input.actorId,
          actorName: input.actorName,
          note: input.note,
        },
      });
    }
  });
}

export async function upgradeSite(input: {
  organizationId: string;
  actorId: string;
  installedSerialId: string;
  replacementSerialId: string;
  vehicleId?: string;
  note: string;
}) {
  if (input.installedSerialId === input.replacementSerialId) {
    throw new AppError("Choose the unit already at the site and a different unit from the car");
  }
  await prisma.$transaction(async (tx) => {
    const [installed, replacement] = await Promise.all([
      tx.serialUnit.findFirst({ where: { id: input.installedSerialId, organizationId: input.organizationId } }),
      tx.serialUnit.findFirst({ where: { id: input.replacementSerialId, organizationId: input.organizationId } }),
    ]);
    if (!installed || installed.status !== "INSTALLED" || !installed.siteId) {
      throw new AppError("Choose a unit that is installed at a customer site");
    }
    if (!replacement || replacement.status !== "ON_VEHICLE" || !replacement.vehicleId) {
      throw new AppError("The replacement has to be available on a car");
    }
    if (input.vehicleId && replacement.vehicleId !== input.vehicleId) {
      throw new AppError("The replacement has to be on the car you are in.");
    }
    const siteId = installed.siteId;
    const vehicleId = replacement.vehicleId;
    await tx.serialUnit.update({
      where: { id: replacement.id },
      data: { status: "INSTALLED", vehicleId: null, warehouseId: null, siteId, hotspotId: null },
    });
    await tx.serialUnit.update({
      where: { id: installed.id },
      data: { status: "ON_VEHICLE", siteId: null, warehouseId: null, hotspotId: null, vehicleId },
    });
    await tx.movement.create({
      data: {
        organizationId: input.organizationId,
        type: "UPGRADE",
        productId: replacement.productId,
        serialUnitId: replacement.id,
        quantity: 1,
        fromHolderType: "VEHICLE",
        fromHolderId: vehicleId,
        siteId,
        actorId: input.actorId,
        note: input.note || `Replaced ${installed.serialNumber}`,
      },
    });
    await tx.movement.create({
      data: {
        organizationId: input.organizationId,
        type: "RETRIEVE",
        productId: installed.productId,
        serialUnitId: installed.id,
        quantity: 1,
        toHolderType: "VEHICLE",
        toHolderId: vehicleId,
        siteId,
        actorId: input.actorId,
        note: input.note || `Replaced by ${replacement.serialNumber}`,
      },
    });
  });
}

export async function retrieveToVehicle(input: {
  organizationId: string;
  actorId: string;
  vehicleId: string;
  serialIds: string[];
  note: string;
  allowRetired?: boolean;
}) {
  await prisma.$transaction(async (tx) => {
    const vehicle = await vehicleInCompany(tx, input.organizationId, input.vehicleId);
    const units = await serialsInCompany(tx, input.organizationId, input.serialIds);
    if (units.some((unit) => unit.status === "RETIRED") && !input.note.trim()) {
      throw new AppError("Note which unit was used, or why this one is coming back");
    }
    for (const unit of units) {
      const fromUsed = unit.status === "INSTALLED" || (input.allowRetired && unit.status === "RETIRED");
      const fromHotspot = unit.status === "HOTSPOT" && unit.hotspotId;
      if (!fromUsed && !fromHotspot) {
        throw new AppError(`${unit.serialNumber} is not out as a used unit or at a hotspot`);
      }
      const siteId = unit.siteId;
      const hotspotId = unit.hotspotId;
      if (input.allowRetired) {
        await tx.jobEquipment.deleteMany({ where: { organizationId: input.organizationId, serialUnitId: unit.id } });
      }
      await tx.serialUnit.update({
        where: { id: unit.id },
        data: { status: "ON_VEHICLE", siteId: null, hotspotId: null, warehouseId: null, vehicleId: vehicle.id },
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "RETRIEVE",
          productId: unit.productId,
          serialUnitId: unit.id,
          quantity: 1,
          toHolderType: "VEHICLE",
          toHolderId: vehicle.id,
          siteId,
          hotspotId,
          actorId: input.actorId,
          note: input.note,
        },
      });
    }
  });
}

export async function returnFromVehicle(input: {
  organizationId: string;
  actorId: string;
  vehicleId: string;
  warehouseId: string;
  serialIds: string[];
  quantities: { productId: string; quantity: number }[];
  note: string;
}) {
  if (input.serialIds.length === 0 && input.quantities.length === 0) {
    throw new AppError("Select equipment or a quantity to return");
  }

  await prisma.$transaction(async (tx) => {
    const vehicle = await vehicleInCompany(tx, input.organizationId, input.vehicleId);
    await warehouseInCompany(tx, input.organizationId, input.warehouseId);

    if (input.serialIds.length > 0) {
      const units = await tx.serialUnit.findMany({
        where: { id: { in: input.serialIds }, organizationId: input.organizationId },
      });
      if (units.length !== input.serialIds.length) {
        throw new AppError("One of those serial numbers is not in your company");
      }
      for (const unit of units) {
        if (unit.status !== "ON_VEHICLE" || unit.vehicleId !== vehicle.id) {
          throw new AppError(`${unit.serialNumber} is not on that vehicle`);
        }
        await tx.serialUnit.update({
          where: { id: unit.id },
          data: { status: "IN_STOCK", vehicleId: null, warehouseId: input.warehouseId, siteId: null, hotspotId: null },
        });
        await tx.movement.create({
          data: {
            organizationId: input.organizationId,
            type: "RETURN",
            productId: unit.productId,
            serialUnitId: unit.id,
            quantity: 1,
            fromHolderType: "VEHICLE",
            fromHolderId: vehicle.id,
            toHolderType: "WAREHOUSE",
            toHolderId: input.warehouseId,
            actorId: input.actorId,
            note: input.note,
          },
        });
      }
    }

    for (const item of input.quantities) {
      const product = await productInCompany(tx, input.organizationId, item.productId);
      if (product.tracking !== "QUANTITY") {
        throw new AppError(`${product.name} is tracked by serial number`);
      }
      const balance = await tx.stockBalance.findUnique({
        where: {
          organizationId_productId_holderType_holderId: {
            organizationId: input.organizationId,
            productId: product.id,
            holderType: "VEHICLE",
            holderId: vehicle.id,
          },
        },
      });
      if ((balance?.quantity ?? 0) < item.quantity) {
        throw new AppError(`That vehicle only has ${balance?.quantity ?? 0} ${product.unit} of ${product.name}`);
      }
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "VEHICLE",
        holderId: vehicle.id,
        delta: -item.quantity,
      });
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "WAREHOUSE",
        holderId: input.warehouseId,
        delta: item.quantity,
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "RETURN",
          productId: product.id,
          quantity: item.quantity,
          fromHolderType: "VEHICLE",
          fromHolderId: vehicle.id,
          toHolderType: "WAREHOUSE",
          toHolderId: input.warehouseId,
          actorId: input.actorId,
          note: input.note,
        },
      });
    }
  });
}

export async function returnInstalled(input: {
  organizationId: string;
  actorId: string;
  warehouseId: string;
  serialIds: string[];
  note: string;
  allowRetired?: boolean;
}) {
  if (input.serialIds.length === 0) throw new AppError("Select an installed unit to return");

  await prisma.$transaction(async (tx) => {
    await warehouseInCompany(tx, input.organizationId, input.warehouseId);
    const units = await tx.serialUnit.findMany({
      where: { id: { in: input.serialIds }, organizationId: input.organizationId },
    });
    if (units.length !== input.serialIds.length) {
      throw new AppError("One of those serial numbers is not in your company");
    }
    if (units.some((unit) => unit.status === "RETIRED") && !input.note.trim()) {
      throw new AppError("Note which unit was used, or why this one is coming back");
    }
    for (const unit of units) {
      const used = unit.status === "INSTALLED" || (input.allowRetired && unit.status === "RETIRED");
      if (!used) {
        throw new AppError(`${unit.serialNumber} is not a used unit`);
      }
      const siteId = unit.siteId;
      if (input.allowRetired) {
        await tx.jobEquipment.deleteMany({ where: { organizationId: input.organizationId, serialUnitId: unit.id } });
      }
      await tx.serialUnit.update({
        where: { id: unit.id },
        data: { status: "IN_STOCK", siteId: null, vehicleId: null, warehouseId: input.warehouseId, hotspotId: null },
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "RETURN",
          productId: unit.productId,
          serialUnitId: unit.id,
          quantity: 1,
          siteId,
          toHolderType: "WAREHOUSE",
          toHolderId: input.warehouseId,
          actorId: input.actorId,
          note: input.note,
        },
      });
    }
  });
}

export async function transferStock(input: {
  organizationId: string;
  actorId: string;
  fromVehicleId: string;
  toVehicleId: string;
  serialIds: string[];
  quantities: { productId: string; quantity: number }[];
  note: string;
}) {
  if (input.fromVehicleId === input.toVehicleId) {
    throw new AppError("Choose a different vehicle");
  }
  if (input.serialIds.length === 0 && input.quantities.length === 0) {
    throw new AppError("Select equipment or a quantity to move");
  }

  await prisma.$transaction(async (tx) => {
    const fromVehicle = await vehicleInCompany(tx, input.organizationId, input.fromVehicleId);
    const toVehicle = await vehicleInCompany(tx, input.organizationId, input.toVehicleId);

    if (input.serialIds.length > 0) {
      const units = await tx.serialUnit.findMany({
        where: { id: { in: input.serialIds }, organizationId: input.organizationId },
      });
      if (units.length !== input.serialIds.length) {
        throw new AppError("One of those serial numbers is not in your company");
      }
      const reserved = await tx.jobEquipment.findFirst({
        where: {
          organizationId: input.organizationId,
          serialUnitId: { in: input.serialIds },
          job: { status: "ON_SITE" },
        },
        select: { serialUnitId: true },
      });
      if (reserved) {
        const unit = units.find((item) => item.id === reserved.serialUnitId);
        throw new AppError(`${unit?.serialNumber ?? "That unit"} is on the job in progress. Remove it from the job first.`);
      }
      for (const unit of units) {
        if ((unit.status !== "ON_VEHICLE" && unit.status !== "TESTING") || unit.vehicleId !== fromVehicle.id) {
          throw new AppError(`${unit.serialNumber} is not on that vehicle`);
        }
        await tx.serialUnit.update({
          where: { id: unit.id },
          data: { vehicleId: toVehicle.id },
        });
        await tx.movement.create({
          data: {
            organizationId: input.organizationId,
            type: "TRANSFER",
            productId: unit.productId,
            serialUnitId: unit.id,
            quantity: 1,
            fromHolderType: "VEHICLE",
            fromHolderId: fromVehicle.id,
            toHolderType: "VEHICLE",
            toHolderId: toVehicle.id,
            actorId: input.actorId,
            note: input.note,
          },
        });
      }
    }

    for (const item of input.quantities) {
      const product = await productInCompany(tx, input.organizationId, item.productId);
      if (product.tracking !== "QUANTITY") {
        throw new AppError(`${product.name} is tracked by serial number`);
      }
      const balance = await tx.stockBalance.findUnique({
        where: {
          organizationId_productId_holderType_holderId: {
            organizationId: input.organizationId,
            productId: product.id,
            holderType: "VEHICLE",
            holderId: fromVehicle.id,
          },
        },
      });
      if ((balance?.quantity ?? 0) < item.quantity) {
        throw new AppError(`That vehicle only has ${balance?.quantity ?? 0} ${product.unit} of ${product.name}`);
      }
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "VEHICLE",
        holderId: fromVehicle.id,
        delta: -item.quantity,
      });
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "VEHICLE",
        holderId: toVehicle.id,
        delta: item.quantity,
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "TRANSFER",
          productId: product.id,
          quantity: item.quantity,
          fromHolderType: "VEHICLE",
          fromHolderId: fromVehicle.id,
          toHolderType: "VEHICLE",
          toHolderId: toVehicle.id,
          actorId: input.actorId,
          note: input.note,
        },
      });
    }
  });
}

export async function moveBetweenWarehouses(input: {
  organizationId: string;
  actorId: string;
  fromWarehouseId: string;
  toWarehouseId: string;
  serialId: string | null;
  productId: string | null;
  quantity: number | null;
  note: string;
}) {
  if (input.fromWarehouseId === input.toWarehouseId) {
    throw new AppError("Choose a different warehouse");
  }

  return prisma.$transaction(async (tx) => {
    const from = await warehouseInCompany(tx, input.organizationId, input.fromWarehouseId);
    const to = await warehouseInCompany(tx, input.organizationId, input.toWarehouseId);

    if (input.serialId) {
      const unit = await tx.serialUnit.findFirst({
        where: { id: input.serialId, organizationId: input.organizationId },
      });
      if (!unit || unit.status !== "IN_STOCK" || unit.warehouseId !== from.id) {
        throw new AppError("That unit is not in this warehouse");
      }
      await tx.serialUnit.update({
        where: { id: unit.id },
        data: { warehouseId: to.id },
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "TRANSFER",
          productId: unit.productId,
          serialUnitId: unit.id,
          quantity: 1,
          fromHolderType: "WAREHOUSE",
          fromHolderId: from.id,
          toHolderType: "WAREHOUSE",
          toHolderId: to.id,
          actorId: input.actorId,
          note: input.note,
        },
      });
      return `Moved ${unit.serialNumber} to ${to.name}.`;
    }

    if (!input.productId || !input.quantity) {
      throw new AppError("Choose a product and a quantity to move");
    }
    const product = await productInCompany(tx, input.organizationId, input.productId);
    if (product.tracking !== "QUANTITY") {
      throw new AppError(`${product.name} is tracked by serial number`);
    }
    const balance = await tx.stockBalance.findUnique({
      where: {
        organizationId_productId_holderType_holderId: {
          organizationId: input.organizationId,
          productId: product.id,
          holderType: "WAREHOUSE",
          holderId: from.id,
        },
      },
    });
    if ((balance?.quantity ?? 0) < input.quantity) {
      throw new AppError(`Only ${balance?.quantity ?? 0} ${product.unit} of ${product.name} are in ${from.name}`);
    }
    await changeBalance(tx, {
      organizationId: input.organizationId,
      productId: product.id,
      holderType: "WAREHOUSE",
      holderId: from.id,
      delta: -input.quantity,
    });
    await changeBalance(tx, {
      organizationId: input.organizationId,
      productId: product.id,
      holderType: "WAREHOUSE",
      holderId: to.id,
      delta: input.quantity,
    });
    await tx.movement.create({
      data: {
        organizationId: input.organizationId,
        type: "TRANSFER",
        productId: product.id,
        quantity: input.quantity,
        fromHolderType: "WAREHOUSE",
        fromHolderId: from.id,
        toHolderType: "WAREHOUSE",
        toHolderId: to.id,
        actorId: input.actorId,
        note: input.note,
      },
    });
    return `Moved ${input.quantity} ${product.unit} of ${product.name} to ${to.name}.`;
  });
}

export async function adjustStock(input: {
  organizationId: string;
  actorId: string;
  warehouseId: string;
  productId: string;
  delta: number;
  note: string;
}) {
  await prisma.$transaction(async (tx) => {
    const product = await productInCompany(tx, input.organizationId, input.productId);
    await warehouseInCompany(tx, input.organizationId, input.warehouseId);
    if (product.tracking !== "QUANTITY") {
      throw new AppError("Serialized equipment is adjusted by receiving, dispatching, or retiring a unit");
    }
    if (!input.note) throw new AppError("Add a note explaining the adjustment");
    await changeBalance(tx, {
      organizationId: input.organizationId,
      productId: product.id,
      holderType: "WAREHOUSE",
      holderId: input.warehouseId,
      delta: input.delta,
    });
    await tx.movement.create({
      data: {
        organizationId: input.organizationId,
        type: "ADJUST",
        productId: product.id,
        quantity: Math.abs(input.delta),
        fromHolderType: input.delta < 0 ? "WAREHOUSE" : null,
        fromHolderId: input.delta < 0 ? input.warehouseId : null,
        toHolderType: input.delta > 0 ? "WAREHOUSE" : null,
        toHolderId: input.delta > 0 ? input.warehouseId : null,
        actorId: input.actorId,
        note: input.note,
      },
    });
  });
}

export async function reportHotspotStolen(input: {
  organizationId: string;
  actorId: string;
  hotspotId: string;
  note: string;
}) {
  const note = input.note.trim();
  if (!note) throw new AppError("Add a note about what was stolen");
  return prisma.$transaction(async (tx) => {
    const hotspot = await tx.hotspot.findFirst({
      where: { id: input.hotspotId, organizationId: input.organizationId },
    });
    if (!hotspot) throw new AppError("That hotspot is not in your company");
    if (hotspot.stolenAt) throw new AppError("This hotspot is already marked stolen");
    const units = await tx.serialUnit.findMany({
      where: { organizationId: input.organizationId, hotspotId: hotspot.id, status: "HOTSPOT" },
    });
    for (const unit of units) {
      await tx.serialUnit.update({
        where: { id: unit.id },
        data: { status: "STOLEN", warehouseId: null, vehicleId: null, siteId: null, hotspotId: null },
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "STOLEN",
          productId: unit.productId,
          serialUnitId: unit.id,
          quantity: 1,
          hotspotId: hotspot.id,
          actorId: input.actorId,
          note,
        },
      });
    }
    await tx.hotspot.update({
      where: { id: hotspot.id },
      data: { stolenAt: new Date() },
    });
    return units.length;
  });
}

export async function retireSerial(input: {
  organizationId: string;
  actorId: string;
  serialId: string;
  note: string;
}) {
  await prisma.$transaction(async (tx) => {
    const unit = await tx.serialUnit.findFirst({
      where: { id: input.serialId, organizationId: input.organizationId },
    });
    if (!unit) throw new AppError("That unit is not in your company");
    if (unit.status === "RETIRED") throw new AppError(`${unit.serialNumber} is already retired`);
    if (!input.note) throw new AppError("Add a note explaining why this unit is retired");

    await tx.serialUnit.update({
      where: { id: unit.id },
      data: { status: "RETIRED", warehouseId: null, vehicleId: null, siteId: null, hotspotId: null },
    });
    await tx.movement.create({
      data: {
        organizationId: input.organizationId,
        type: "RETIRE",
        productId: unit.productId,
        serialUnitId: unit.id,
        quantity: 1,
        fromHolderType: unit.warehouseId ? "WAREHOUSE" : unit.vehicleId ? "VEHICLE" : null,
        fromHolderId: unit.warehouseId ?? unit.vehicleId,
        siteId: unit.siteId,
        hotspotId: unit.hotspotId,
        actorId: input.actorId,
        note: input.note,
      },
    });
  });
}

export async function correctUsedNote(input: { organizationId: string; serialId: string; note: string }) {
  const note = input.note.trim();
  if (!note) throw new AppError("Note where this was used, or which unit was used");
  const unit = await prisma.serialUnit.findFirst({
    where: { id: input.serialId, organizationId: input.organizationId, status: { in: ["INSTALLED", "RETIRED"] } },
  });
  if (!unit) throw new AppError("That unit is not on the used list");
  const movement = await prisma.movement.findFirst({
    where: { organizationId: input.organizationId, serialUnitId: unit.id },
    orderBy: { createdAt: "desc" },
  });
  if (!movement) throw new AppError("That unit has no note to correct");
  await prisma.movement.update({ where: { id: movement.id }, data: { note } });
  return unit.serialNumber;
}

export async function correctUsedQuantityNote(input: { organizationId: string; movementId: string; note: string }) {
  const note = input.note.trim();
  if (!note) throw new AppError("Note where this was used");
  const movement = await prisma.movement.findFirst({
    where: {
      id: input.movementId,
      organizationId: input.organizationId,
      type: "USE",
      serialUnitId: null,
      toHolderType: null,
    },
  });
  if (!movement) throw new AppError("That used quantity is no longer on the list");
  await prisma.movement.update({ where: { id: movement.id }, data: { note } });
}

export async function restoreUsedQuantity(input: {
  organizationId: string;
  actorId: string;
  movementId: string;
  note: string;
}) {
  const note = input.note.trim();
  if (!note) throw new AppError("Note which quantity was actually used");
  await prisma.$transaction(async (tx) => {
    const movement = await tx.movement.findFirst({
      where: {
        id: input.movementId,
        organizationId: input.organizationId,
        type: "USE",
        serialUnitId: null,
        toHolderType: null,
      },
      include: { product: true },
    });
    if (!movement) throw new AppError("That used quantity is no longer on the list");

    let holderType = movement.fromHolderType === "VEHICLE" || movement.fromHolderType === "WAREHOUSE" ? movement.fromHolderType : null;
    let holderId = movement.fromHolderId;
    if (holderType === "WAREHOUSE" && holderId) {
      const warehouse = await tx.warehouse.findFirst({ where: { id: holderId, organizationId: input.organizationId } });
      if (!warehouse) holderType = null;
    } else if (holderType === "VEHICLE" && holderId) {
      const vehicle = await tx.vehicle.findFirst({ where: { id: holderId, organizationId: input.organizationId } });
      if (!vehicle) holderType = null;
    } else {
      holderType = null;
    }
    if (!holderType || !holderId) {
      const warehouse = await tx.warehouse.findFirst({
        where: { organizationId: input.organizationId },
        orderBy: { name: "asc" },
      });
      if (!warehouse) throw new AppError("Add a warehouse before putting this quantity back");
      holderType = "WAREHOUSE";
      holderId = warehouse.id;
    }

    await changeBalance(tx, {
      organizationId: input.organizationId,
      productId: movement.productId,
      holderType,
      holderId,
      delta: movement.quantity,
    });
    await tx.movement.create({
      data: {
        organizationId: input.organizationId,
        type: "RETURN",
        productId: movement.productId,
        quantity: movement.quantity,
        toHolderType: holderType,
        toHolderId: holderId,
        actorId: input.actorId,
        jobId: movement.jobId,
        note,
      },
    });
    await tx.movement.update({
      where: { id: movement.id },
      data: { toHolderType: holderType, toHolderId: holderId },
    });
    if (movement.jobId) {
      const line = await tx.jobEquipment.findFirst({
        where: {
          organizationId: input.organizationId,
          jobId: movement.jobId,
          productId: movement.productId,
          serialUnitId: null,
          quantity: movement.quantity,
        },
      });
      if (line) await tx.jobEquipment.delete({ where: { id: line.id } });
    }
  });
}

export async function useUpStock(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  vehicleId: string;
  serialIds: string[];
  quantities: { productId: string; quantity: number }[];
  note: string;
  jobId?: string | null;
}) {
  const note = input.note.trim();
  if (!note) throw new AppError("Add a reason or where it was used");
  if (input.serialIds.length === 0 && input.quantities.length === 0) {
    throw new AppError("Select a unit or enter a quantity to use");
  }
  await prisma.$transaction(async (tx) => {
    const vehicle = await vehicleInCompany(tx, input.organizationId, input.vehicleId);
    if (input.serialIds.length > 0) {
      const units = await tx.serialUnit.findMany({
        where: { id: { in: input.serialIds }, organizationId: input.organizationId },
      });
      if (units.length !== input.serialIds.length) {
        throw new AppError("One of those serial numbers is not in your company");
      }
      for (const unit of units) {
        if (unit.status !== "ON_VEHICLE" || unit.vehicleId !== vehicle.id) {
          throw new AppError(`${unit.serialNumber} is not on that vehicle`);
        }
        await tx.serialUnit.update({
          where: { id: unit.id },
          data: { status: "INSTALLED", vehicleId: null, warehouseId: null, siteId: null, hotspotId: null },
        });
        await tx.movement.create({
          data: {
            organizationId: input.organizationId,
            type: "USE",
            productId: unit.productId,
            serialUnitId: unit.id,
            quantity: 1,
            fromHolderType: "VEHICLE",
            fromHolderId: vehicle.id,
            actorId: input.actorId,
            actorName: input.actorName,
            jobId: input.jobId ?? null,
            note,
          },
        });
      }
    }
    for (const item of input.quantities) {
      await consumeQuantity(tx, {
        organizationId: input.organizationId,
        actorId: input.actorId,
        actorName: input.actorName,
        vehicleId: vehicle.id,
        productId: item.productId,
        quantity: item.quantity,
        jobId: input.jobId ?? null,
        note,
      });
    }
  });
}

/** Office staff record use straight from a warehouse. The stock never goes onto a vehicle. */
export async function useFromWarehouse(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  warehouseId: string;
  serialIds: string[];
  quantities: { productId: string; quantity: number }[];
  note: string;
  jobId?: string | null;
}) {
  const note = input.note.trim();
  if (!note) throw new AppError("Add a reason or where it was used");
  if (input.serialIds.length === 0 && input.quantities.length === 0) {
    throw new AppError("Select a unit or enter a quantity to use");
  }
  await prisma.$transaction(async (tx) => {
    const warehouse = await warehouseInCompany(tx, input.organizationId, input.warehouseId);
    if (input.serialIds.length > 0) {
      const units = await tx.serialUnit.findMany({
        where: { id: { in: input.serialIds }, organizationId: input.organizationId },
      });
      if (units.length !== input.serialIds.length) {
        throw new AppError("One of those serial numbers is not in your company");
      }
      for (const unit of units) {
        if (unit.status !== "IN_STOCK" || unit.warehouseId !== warehouse.id) {
          throw new AppError(`${unit.serialNumber} is not in that warehouse`);
        }
        await tx.serialUnit.update({
          where: { id: unit.id },
          data: { status: "INSTALLED", vehicleId: null, warehouseId: null, siteId: null, hotspotId: null },
        });
        await tx.movement.create({
          data: {
            organizationId: input.organizationId,
            type: "USE",
            productId: unit.productId,
            serialUnitId: unit.id,
            quantity: 1,
            fromHolderType: "WAREHOUSE",
            fromHolderId: warehouse.id,
            actorId: input.actorId,
            actorName: input.actorName,
            jobId: input.jobId ?? null,
            note,
          },
        });
      }
    }
    for (const item of input.quantities) {
      const product = await productInCompany(tx, input.organizationId, item.productId);
      if (product.tracking !== "QUANTITY") throw new AppError(`${product.name} is tracked by serial number`);
      const balance = await tx.stockBalance.findUnique({
        where: {
          organizationId_productId_holderType_holderId: {
            organizationId: input.organizationId,
            productId: product.id,
            holderType: "WAREHOUSE",
            holderId: warehouse.id,
          },
        },
      });
      const onHand = balance?.quantity ?? 0;
      if (onHand < item.quantity) {
        throw new AppError(`Only ${onHand} ${product.unit} of ${product.name} are in that warehouse`);
      }
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "WAREHOUSE",
        holderId: warehouse.id,
        delta: -item.quantity,
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "USE",
          productId: product.id,
          quantity: item.quantity,
          fromHolderType: "WAREHOUSE",
          fromHolderId: warehouse.id,
          actorId: input.actorId,
          actorName: input.actorName,
          jobId: input.jobId ?? null,
          note,
        },
      });
    }
  });
}

export async function consumeJobQuantity(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  jobId: string;
  vehicleId: string;
  productId: string;
  quantity: number;
}) {
  return prisma.$transaction(async (tx) => {
    await consumeQuantity(tx, { ...input, note: "Used on a job" });
    return tx.jobEquipment.create({
      data: {
        organizationId: input.organizationId,
        jobId: input.jobId,
        productId: input.productId,
        quantity: input.quantity,
      },
    });
  });
}

export async function restoreJobQuantity(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  equipmentId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const row = await tx.jobEquipment.findFirst({
      where: { id: input.equipmentId, organizationId: input.organizationId },
      include: { product: true, job: true },
    });
    if (!row) throw new AppError("That equipment is not on this job");
    if (!row.serialUnitId) {
      if (!row.job.vehicleId) throw new AppError("That job is no longer on a car");
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: row.productId,
        holderType: "VEHICLE",
        holderId: row.job.vehicleId,
        delta: row.quantity,
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "USE",
          productId: row.productId,
          quantity: row.quantity,
          toHolderType: "VEHICLE",
          toHolderId: row.job.vehicleId,
          actorId: input.actorId,
          actorName: input.actorName,
          jobId: row.jobId,
          note: "Put back on the car",
        },
      });
    }
    await tx.jobEquipment.delete({ where: { id: row.id } });
    return row.product.name;
  });
}

export async function releaseJobQuantities(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  jobId: string;
}) {
  const lines = await prisma.jobEquipment.findMany({
    where: { organizationId: input.organizationId, jobId: input.jobId, serialUnitId: null },
    select: { id: true },
  });
  for (const line of lines) {
    await restoreJobQuantity({ ...input, equipmentId: line.id });
  }
  await prisma.jobEquipment.deleteMany({
    where: { organizationId: input.organizationId, jobId: input.jobId },
  });
}

async function consumeQuantity(
  tx: Tx,
  input: {
    organizationId: string;
    actorId: string;
    actorName: string;
    vehicleId: string;
    productId: string;
    quantity: number;
    jobId: string | null;
    note: string;
  },
) {
  const product = await productInCompany(tx, input.organizationId, input.productId);
  if (product.tracking !== "QUANTITY") throw new AppError(`${product.name} is tracked by serial number`);
  const balance = await tx.stockBalance.findUnique({
    where: {
      organizationId_productId_holderType_holderId: {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "VEHICLE",
        holderId: input.vehicleId,
      },
    },
  });
  const onCar = balance?.quantity ?? 0;
  if (onCar < input.quantity) {
    throw new AppError(`Only ${onCar} ${product.unit} of ${product.name} are on this car`);
  }
  await changeBalance(tx, {
    organizationId: input.organizationId,
    productId: product.id,
    holderType: "VEHICLE",
    holderId: input.vehicleId,
    delta: -input.quantity,
  });
  await tx.movement.create({
    data: {
      organizationId: input.organizationId,
      type: "USE",
      productId: product.id,
      quantity: input.quantity,
      fromHolderType: "VEHICLE",
      fromHolderId: input.vehicleId,
      actorId: input.actorId,
      actorName: input.actorName,
      jobId: input.jobId,
      note: input.note,
    },
  });
}

export async function issueJobEquipment(input: {
  organizationId: string;
  actorId: string;
  actorName: string;
  jobId: string;
  vehicleId: string;
  lines: { productId: string; quantity: number }[];
  note: string;
}) {
  if (input.lines.length === 0) return;
  await prisma.$transaction(async (tx) => {
    await vehicleInCompany(tx, input.organizationId, input.vehicleId);
    for (const line of input.lines) {
      const product = await productInCompany(tx, input.organizationId, line.productId);
      if (product.tracking !== "QUANTITY") {
        throw new AppError(`${product.name} is tracked by serial number. Dispatch it from the Dispatch page.`);
      }
      const source = await tx.stockBalance.findFirst({
        where: {
          organizationId: input.organizationId,
          productId: product.id,
          holderType: "WAREHOUSE",
          quantity: { gte: line.quantity },
        },
        orderBy: { quantity: "desc" },
      });
      if (!source) {
        throw new AppError(`Not enough ${product.name} is together in one warehouse to dispatch.`);
      }
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "WAREHOUSE",
        holderId: source.holderId,
        delta: -line.quantity,
      });
      await changeBalance(tx, {
        organizationId: input.organizationId,
        productId: product.id,
        holderType: "VEHICLE",
        holderId: input.vehicleId,
        delta: line.quantity,
      });
      await tx.movement.create({
        data: {
          organizationId: input.organizationId,
          type: "ISSUE",
          productId: product.id,
          quantity: line.quantity,
          fromHolderType: "WAREHOUSE",
          fromHolderId: source.holderId,
          toHolderType: "VEHICLE",
          toHolderId: input.vehicleId,
          actorId: input.actorId,
          actorName: input.actorName,
          jobId: input.jobId,
          note: input.note || `Dispatched for ${product.name}`,
        },
      });
    }
  });
}
