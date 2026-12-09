"use server";

import { Prisma } from "@prisma/client";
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
  trackingFrom,
} from "@/lib/form";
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
  });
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
    await prisma.user.update({
      where: { id: user.userId },
      data: { activeVehicleId: vehicle.id },
    });
    return `You are in ${vehicle.name} · ${vehicle.plate}`;
  });
}

export async function createCustomer(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/customers");
  const query = returnTo === "/customers" ? customerListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const name = requiredText(formData, "name", "Customer name", 80);
    const enteredAccount = optionalText(formData, "accountNumber", 40);
    if (user.role === "TECHNICIAN" && !enteredAccount) {
      throw new AppError("Account number is required");
    }
    const accountNumber = enteredAccount || `FIELD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const phone = optionalText(formData, "phone", 40);
    try {
      const customer = await prisma.customer.create({
        data: {
          organizationId: user.organizationId,
          name,
          accountNumber,
          phone,
        },
      });
      query?.set("id", customer.id);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new AppError("That account number is already used");
      }
      throw error;
    }
    return `${name} added`;
  }, query);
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
