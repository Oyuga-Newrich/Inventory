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
  returnPath,
  skuFrom,
  warehouseViewQuery,
  trackingFrom,
} from "@/lib/form";
import { openVehicleJob } from "@/lib/crew";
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
  await runAction(returnTo, async () => {
    const name = requiredText(formData, "name", "Vehicle name", 80);
    const plate = requiredText(formData, "plate", "Plate", 20).toUpperCase();
    try {
      await prisma.vehicle.create({
        data: { organizationId: user.organizationId, name, plate },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("A vehicle with that plate is already in your company");
      }
      throw error;
    }
    return `${name} added`;
  });
}

export async function deleteVehicle(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/vehicles");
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
  });
}

export async function createHotspot(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/hotspots");
  await runAction(returnTo, async () => {
    const name = requiredText(formData, "name", "Hotspot name", 80);
    const address = optionalText(formData, "address", 160);
    try {
      await prisma.hotspot.create({
        data: { organizationId: user.organizationId, name, address },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("A hotspot with that name already exists");
      }
      throw error;
    }
    return `${name} added`;
  });
}

export async function selectVehicle(formData: FormData) {
  const user = await requireRole(["TECHNICIAN"]);
  const returnTo = returnPath(formData, "/vehicles");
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
    await prisma.user.update({
      where: { id: user.userId },
      data: { activeVehicleId: vehicle.id },
    });
    return `You are in ${vehicle.name} · ${vehicle.plate}`;
  });
}

async function insertCustomer(organizationId: string, formData: FormData) {
  const name = requiredText(formData, "name", "Customer name", 80);
  const accountNumber = requiredText(formData, "accountNumber", "Account number", 40);
  const phone = requiredText(formData, "phone", "Phone", 40);
  const location = optionalText(formData, "location", 120);
  try {
    return await prisma.customer.create({
      data: { organizationId, name, accountNumber, phone, location },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("That account number is already used");
    }
    throw error;
  }
}

export async function createCustomer(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/customers");
  const query = returnTo === "/customers" ? customerListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const customer = await insertCustomer(user.organizationId, formData);
    query?.set("id", customer.id);
    return `${customer.name} added`;
  }, query);
}

export async function addCustomerNow(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  try {
    const customer = await insertCustomer(user.organizationId, formData);
    revalidatePath("/customers");
    revalidatePath("/schedule");
    return { ok: true as const, id: customer.id, name: customer.name, location: customer.location };
  } catch (error) {
    if (error instanceof AppError) return { ok: false as const, error: error.message };
    throw error;
  }
}

export async function createSite(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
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
