"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/action";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  idFrom,
  optionalText,
  reorderFrom,
  requiredText,
  customerListQuery,
  hotspotListQuery,
  returnPath,
  vehicleBoardQuery,
  skuFrom,
  warehouseViewQuery,
  trackingFrom,
} from "@/lib/form";
import { openVehicleJob } from "@/lib/crew";
import { CREW_LIMIT } from "@/lib/crew-size";
import { recordVehicleStay } from "@/lib/vehicle-log";
import { requireRole } from "@/lib/session";
import { assertSettingValue } from "@/lib/settings";

export async function createProduct(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/products");
  await runAction(returnTo, async () => {
    const sku = skuFrom(formData);
    const name = requiredText(formData, "name", "Product name", 80);
    const category = requiredText(formData, "category", "Category", 40);
    const unit = requiredText(formData, "unit", "Unit", 20);
    await assertSettingValue(user.organizationId, "CATEGORY", category, "category");
    await assertSettingValue(user.organizationId, "UNIT", unit, "unit");
    const reorderLevel = reorderFrom(formData);
    const tracking = trackingFrom(formData);
    try {
      await prisma.product.create({
        data: {
          organizationId: user.organizationId,
          sku,
          name,
          category,
          unit,
          reorderLevel,
          tracking,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("That SKU is already used in your company");
      }
      throw error;
    }
    return `${name} added to the catalog`;
  });
}

export async function updateProduct(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/products");
  await runAction(returnTo, async () => {
    const productId = idFrom(formData, "productId", "Product");
    const sku = skuFrom(formData);
    const name = requiredText(formData, "name", "Product name", 80);
    const category = requiredText(formData, "category", "Category", 40);
    const unit = requiredText(formData, "unit", "Unit", 20);
    const reorderLevel = reorderFrom(formData);
    const existing = await prisma.product.findFirst({
      where: { id: productId, organizationId: user.organizationId },
    });
    if (!existing) throw new AppError("That product is not in your company");
    await assertSettingValue(user.organizationId, "CATEGORY", category, "category", existing.category);
    await assertSettingValue(user.organizationId, "UNIT", unit, "unit", existing.unit);
    try {
      await prisma.product.update({
        where: { id: existing.id },
        data: { sku, name, category, unit, reorderLevel },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("That SKU is already used in your company");
      }
      throw error;
    }
    return "Product saved";
  });
}

export async function deleteProduct(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/products");
  await runAction(returnTo, async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm that this product should be deleted");
    }
    const productId = idFrom(formData, "productId", "Product");
    const product = await prisma.product.findFirst({
      where: { id: productId, organizationId: user.organizationId },
    });
    if (!product) throw new AppError("That product is not in your company");
    await prisma.$transaction(async (tx) => {
      await tx.movement.deleteMany({ where: { organizationId: user.organizationId, productId: product.id } });
      await tx.serialUnit.deleteMany({ where: { organizationId: user.organizationId, productId: product.id } });
      await tx.stockBalance.deleteMany({ where: { organizationId: user.organizationId, productId: product.id } });
      await tx.product.delete({ where: { id: product.id } });
    });
    return `${product.name} deleted`;
  });
}

export async function createWarehouse(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/warehouses");
  await runAction(returnTo, async () => {
    const name = requiredText(formData, "name", "Warehouse name", 80);
    try {
      await prisma.warehouse.create({
        data: { organizationId: user.organizationId, name },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("A warehouse with that name already exists");
      }
      throw error;
    }
    return `${name} added`;
  }, returnTo === "/warehouses" ? warehouseViewQuery(formData) : undefined);
}

export async function renameWarehouse(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/warehouses");
  await runAction(returnTo, async () => {
    const warehouseId = idFrom(formData, "warehouseId", "Warehouse");
    const name = requiredText(formData, "name", "Warehouse name", 80);
    const warehouse = await prisma.warehouse.findFirst({
      where: { id: warehouseId, organizationId: user.organizationId },
    });
    if (!warehouse) throw new AppError("That warehouse is not in your company");
    if (warehouse.name === name) return "Warehouse name unchanged";
    try {
      await prisma.warehouse.update({
        where: { id: warehouse.id },
        data: { name },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("A warehouse with that name already exists");
      }
      throw error;
    }
    return `Renamed to ${name}`;
  }, returnTo === "/warehouses" ? warehouseViewQuery(formData) : undefined);
}

export async function deleteWarehouse(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/warehouses");
  await runAction(returnTo, async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm that this warehouse should be deleted");
    }
    const warehouseId = idFrom(formData, "warehouseId", "Warehouse");
    const warehouse = await prisma.warehouse.findFirst({
      where: { id: warehouseId, organizationId: user.organizationId },
    });
    if (!warehouse) throw new AppError("That warehouse is not in your company");
    const [serialsInWarehouse, stock] = await Promise.all([
      prisma.serialUnit.count({
        where: { organizationId: user.organizationId, warehouseId: warehouse.id },
      }),
      prisma.stockBalance.aggregate({
        where: { organizationId: user.organizationId, holderType: "WAREHOUSE", holderId: warehouse.id },
        _sum: { quantity: true },
      }),
    ]);
    if (serialsInWarehouse > 0 || (stock._sum.quantity ?? 0) > 0) {
      throw new AppError("Move the equipment out of this warehouse before deleting it");
    }
    await prisma.$transaction(async (tx) => {
      await tx.stockBalance.deleteMany({
        where: { organizationId: user.organizationId, holderType: "WAREHOUSE", holderId: warehouse.id },
      });
      await tx.warehouse.delete({ where: { id: warehouse.id } });
    });
    return `${warehouse.name} deleted`;
  }, returnTo === "/warehouses" ? warehouseViewQuery(formData) : undefined);
}

export async function createVehicle(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/vehicles");
  const query = vehicleBoardQuery(formData);
  await runAction(returnTo, async () => {
    const name = requiredText(formData, "name", "Vehicle name", 80);
    const plate = requiredText(formData, "plate", "Plate", 20).toUpperCase();
    try {
      const created = await prisma.vehicle.create({
        data: { organizationId: user.organizationId, name, plate },
      });
      query.set("vehicle", created.id);
      query.set("tab", "fleet");
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("A vehicle with that plate is already in your company");
      }
      throw error;
    }
    return `${name} added`;
  }, query);
}

export async function deleteVehicle(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/vehicles");
  const query = vehicleBoardQuery(formData);
  query.delete("vehicle");
  await runAction(returnTo, async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm that this vehicle should be deleted");
    }
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const vehicle = await prisma.vehicle.findFirst({
      where: { id: vehicleId, organizationId: user.organizationId },
    });
    if (!vehicle) throw new AppError("That vehicle is not in your company");
    const [serialsOnCar, stock] = await Promise.all([
      prisma.serialUnit.count({
        where: { organizationId: user.organizationId, vehicleId: vehicle.id },
      }),
      prisma.stockBalance.aggregate({
        where: { organizationId: user.organizationId, holderType: "VEHICLE", holderId: vehicle.id },
        _sum: { quantity: true },
      }),
    ]);
    if (serialsOnCar > 0 || (stock._sum.quantity ?? 0) > 0) {
      throw new AppError("Move the equipment off this vehicle before deleting it");
    }
    await prisma.$transaction(async (tx) => {
      await tx.stockBalance.deleteMany({
        where: { organizationId: user.organizationId, holderType: "VEHICLE", holderId: vehicle.id },
      });
      await tx.vehicle.delete({ where: { id: vehicle.id } });
    });
    return `${vehicle.name} deleted`;
  }, query);
}

export async function createHotspot(formData: FormData) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/settings");
  const query = returnTo === "/hotspots" ? hotspotListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const name = requiredText(formData, "name", "Hotspot name", 80);
    const address = optionalText(formData, "address", 160);
    const hostName = optionalText(formData, "hostName", 80);
    const hostPhone = optionalText(formData, "hostPhone", 40);
    try {
      await prisma.hotspot.create({
        data: { organizationId: user.organizationId, name, address, hostName, hostPhone },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("A hotspot with that name already exists");
      }
      throw error;
    }
    return `${name} added`;
  }, query);
}

export async function updateHotspot(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/settings");
  const query = returnTo === "/hotspots" ? hotspotListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const hotspotId = idFrom(formData, "hotspotId", "Hotspot");
    const name = requiredText(formData, "name", "Hotspot name", 80);
    const address = optionalText(formData, "address", 160);
    const hostName = optionalText(formData, "hostName", 80);
    const hostPhone = optionalText(formData, "hostPhone", 40);
    const hotspot = await prisma.hotspot.findFirst({
      where: { id: hotspotId, organizationId: user.organizationId },
    });
    if (!hotspot) throw new AppError("That hotspot is not in your company");
    try {
      await prisma.hotspot.update({
        where: { id: hotspot.id },
        data: { name, address, hostName, hostPhone },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("A hotspot with that name already exists");
      }
      throw error;
    }
    return `${name} updated`;
  }, query);
}

export async function selectVehicle(formData: FormData) {
  const user = await requireRole(["TECHNICIAN"]);
  const returnTo = returnPath(formData, "/vehicles");
  const query = vehicleBoardQuery(formData);
  await runAction(returnTo, async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const vehicle = await prisma.vehicle.findFirst({
      where: { id: vehicleId, organizationId: user.organizationId },
    });
    if (!vehicle) throw new AppError("Choose a vehicle in your company");
    const open = await openVehicleJob(user.organizationId, user.activeVehicleId);
    if (open && vehicle.id !== user.activeVehicleId) {
      throw new AppError("Finish the job on this car before changing vehicles");
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.userId },
        data: { activeVehicleId: vehicle.id },
      });
      await recordVehicleStay(tx, {
        organizationId: user.organizationId,
        userId: user.userId,
        userName: user.name,
        vehicleId: vehicle.id,
      });
    });
    query.set("vehicle", vehicle.id);
    query.set("tab", "fleet");
    return `You are in ${vehicle.name} · ${vehicle.plate}`;
  }, query);
}

export async function startDay(formData: FormData) {
  const user = await requireRole(["TECHNICIAN"]);
  await runAction("/dashboard", async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const vehicle = await prisma.vehicle.findFirst({
      where: { id: vehicleId, organizationId: user.organizationId },
    });
    if (!vehicle) throw new AppError("Choose a vehicle in your company");
    const open = await openVehicleJob(user.organizationId, user.activeVehicleId);
    if (open && user.activeVehicleId !== vehicle.id) {
      throw new AppError("Finish the job on this car before changing vehicles");
    }
    const crewIds = [...new Set([...formData.getAll("crewId")].map(String).filter((id) => id && id !== user.userId))];
    const already = await prisma.user.findMany({
      where: {
        organizationId: user.organizationId,
        activeVehicleId: vehicle.id,
        deactivated: false,
        role: "TECHNICIAN",
      },
      select: { id: true },
    });
    const staying = already.filter((person) => person.id !== user.userId);
    const room = CREW_LIMIT - staying.length - 1;
    if (room < 0) throw new AppError("This car is already full");
    if (crewIds.length > room) {
      throw new AppError(room === 0 ? "This car has no free seats" : `You can add ${room} more`);
    }
    const extras = crewIds.length
      ? await prisma.user.findMany({
          where: {
            organizationId: user.organizationId,
            id: { in: crewIds },
            role: "TECHNICIAN",
            deactivated: false,
          },
          select: { id: true, name: true, activeVehicleId: true },
        })
      : [];
    if (extras.length !== crewIds.length) throw new AppError("Choose technicians from your company");
    for (const person of extras) {
      if (person.activeVehicleId && person.activeVehicleId !== vehicle.id) {
        const busy = await openVehicleJob(user.organizationId, person.activeVehicleId);
        if (busy) throw new AppError(`${person.name} is on a job. They stay with that car.`);
      }
    }
    await prisma.$transaction(async (tx) => {
      const joining = [{ id: user.userId, name: user.name }, ...extras];
      for (const person of joining) {
        await tx.user.update({ where: { id: person.id }, data: { activeVehicleId: vehicle.id } });
        await recordVehicleStay(tx, {
          organizationId: user.organizationId,
          userId: person.id,
          userName: person.name,
          vehicleId: vehicle.id,
        });
      }
    });
    const label = `${vehicle.name} · ${vehicle.plate}`;
    return extras.length ? `Day started in ${label} with ${extras.map((person) => person.name).join(", ")}` : `Day started in ${label}`;
  });
}

export async function endDay() {
  const user = await requireRole(["TECHNICIAN"]);
  await runAction("/vehicles", async () => {
    if (!user.activeVehicleId) throw new AppError("You are not in a car");
    const open = await openVehicleJob(user.organizationId, user.activeVehicleId);
    if (open) throw new AppError("Finish the job on this car before ending the day");
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.userId }, data: { activeVehicleId: null } });
      await recordVehicleStay(tx, {
        organizationId: user.organizationId,
        userId: user.userId,
        userName: user.name,
        vehicleId: null,
      });
    });
    return "Day ended. You have left the car.";
  });
}

export async function checkInVehicle(formData: FormData) {
  const actor = await requireRole(["ADMIN", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/vehicles");
  const query = vehicleBoardQuery(formData);
  await runAction(returnTo, async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const vehicle = await prisma.vehicle.findFirst({
      where: { id: vehicleId, organizationId: actor.organizationId },
    });
    if (!vehicle) throw new AppError("That vehicle is not in your company");
    const occupants = await prisma.user.findMany({
      where: { organizationId: actor.organizationId, activeVehicleId: vehicle.id },
      orderBy: { name: "asc" },
    });
    if (occupants.length === 0) throw new AppError("Nobody is checked into this car");
    const busy = await openVehicleJob(actor.organizationId, vehicle.id);
    if (busy) throw new AppError("Finish the job on this car before checking the crew in");
    await prisma.$transaction(async (tx) => {
      for (const person of occupants) {
        await tx.user.update({ where: { id: person.id }, data: { activeVehicleId: null } });
        await recordVehicleStay(tx, {
          organizationId: actor.organizationId,
          userId: person.id,
          userName: person.name,
          vehicleId: null,
        });
      }
    });
    query.set("vehicle", vehicle.id);
    const names = occupants.map((person) => person.name).join(", ");
    return `${names} checked in`;
  }, query);
}

async function insertCustomer(organizationId: string, formData: FormData) {
  const name = requiredText(formData, "name", "Customer name", 80);
  const accountNumber = requiredText(formData, "accountNumber", "Account number", 40);
  const phone = requiredText(formData, "phone", "Phone", 40);
  const location = optionalText(formData, "location", 120);
  const pin = optionalText(formData, "pin", 300);
  const siteName = optionalText(formData, "siteName", 80);
  const address = optionalText(formData, "address", 200);
  if (siteName) await assertSettingValue(organizationId, "SITE_NAME", siteName, "site name");
  try {
    return await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: { organizationId, name, accountNumber, phone, location, pin },
      });
      if (siteName) {
        await tx.site.create({
          data: { organizationId, customerId: customer.id, name: siteName, address },
        });
      }
      return customer;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("That account number is already used");
    }
    throw error;
  }
}

export async function updateCustomer(formData: FormData) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/customers");
  const query = returnTo === "/customers" ? customerListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const id = idFrom(formData, "customerId", "Customer");
    const accountNumber = requiredText(formData, "accountNumber", "Account number", 40);
    const name = requiredText(formData, "name", "Customer name", 80);
    const phone = requiredText(formData, "phone", "Phone", 40);
    const location = optionalText(formData, "location", 120);
    const pin = optionalText(formData, "pin", 300);
    const customer = await prisma.customer.findFirst({
      where: { id, organizationId: user.organizationId },
    });
    if (!customer) throw new AppError("That customer is not in your company");
    try {
      await prisma.customer.update({
        where: { id: customer.id },
        data: { accountNumber, name, phone, location, pin },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("That account number is already used");
      }
      throw error;
    }
    query?.set("id", customer.id);
    return `Account ${accountNumber} updated`;
  }, query);
}

export async function createCustomer(formData: FormData) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/customers");
  const query = returnTo === "/customers" ? customerListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const customer = await insertCustomer(user.organizationId, formData);
    query?.set("id", customer.id);
    return `${customer.name} added`;
  }, query);
}

export async function addCustomerNow(formData: FormData) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"]);
  try {
    const customer = await insertCustomer(user.organizationId, formData);
    revalidatePath("/customers");
    revalidatePath("/schedule");
    return { ok: true as const, id: customer.id, name: customer.name, accountNumber: customer.accountNumber, location: customer.location };
  } catch (error) {
    if (error instanceof AppError) return { ok: false as const, error: error.message };
    throw error;
  }
}

export async function createSite(formData: FormData) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/customers");
  const query = returnTo === "/customers" ? customerListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const customerId = idFrom(formData, "customerId", "Customer");
    const name = requiredText(formData, "name", "Site name", 80);
    const address = requiredText(formData, "address", "Address", 200);
    await assertSettingValue(user.organizationId, "SITE_NAME", name, "site name");
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, organizationId: user.organizationId },
    });
    if (!customer) throw new AppError("That customer is not in your company");
    const existing = await prisma.site.findFirst({
      where: { customerId: customer.id, organizationId: user.organizationId },
    });
    if (existing) throw new AppError("This customer already has a site");
    try {
      await prisma.site.create({
        data: {
          organizationId: user.organizationId,
          customerId: customer.id,
          name,
          address,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("This customer already has a site");
      }
      throw error;
    }
    return `Site added for ${customer.name}`;
  }, query);
}

export async function deleteCustomer(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/customers");
  const query = returnTo === "/customers" ? customerListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm that this client should be deleted");
    }
    const customerId = idFrom(formData, "customerId", "Client");
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, organizationId: user.organizationId },
      include: { sites: { select: { id: true } } },
    });
    if (!customer) throw new AppError("That client is not in your company");
    const siteIds = customer.sites.map((site) => site.id);
    await prisma.$transaction(async (tx) => {
      if (siteIds.length > 0) {
        const installed = await tx.serialUnit.count({
          where: { organizationId: user.organizationId, siteId: { in: siteIds } },
        });
        if (installed > 0) {
          throw new AppError("This client still has equipment installed. Retrieve it before deleting the account.");
        }
        await tx.job.updateMany({
          where: { organizationId: user.organizationId, siteId: { in: siteIds } },
          data: { siteId: null },
        });
        await tx.movement.updateMany({
          where: { organizationId: user.organizationId, siteId: { in: siteIds } },
          data: { siteId: null },
        });
      }
      await tx.customer.delete({ where: { id: customer.id } });
    });
    return `Account ${customer.accountNumber} deleted`;
  }, query);
}
