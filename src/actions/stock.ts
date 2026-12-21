"use server";

import { runAction } from "@/lib/action";
import { AppError } from "@/lib/errors";
import {
  deltaFrom,
  idFrom,
  hotspotListQuery,
  installedListQuery,
  noteFrom,
  quantitiesFrom,
  serialGroupsFrom,
  quantityFrom,
  returnPath,
  scheduleListQuery,
  serialIdsFrom,
  vehicleBoardQuery,
  warehouseViewQuery,
} from "@/lib/form";
import { requireRole, type CurrentUser } from "@/lib/session";
import {
  adjustStock,
  correctUsedNote,
  correctUsedQuantityNote,
  finishTesting,
  installHotspot,
  installHotspotFromWarehouse,
  installStock,
  useFromWarehouse,
  useUpStock,
  issueStock,
  receiveStock,
  moveBetweenWarehouses,
  reportHotspotStolen,
  retireSerial,
  retrieveToVehicle,
  returnFromVehicle,
  restoreUsedQuantity,
  returnInstalled,
  takeForTesting,
  transferStock,
  upgradeSite,
} from "@/lib/stock";

function assignedVehicle(user: CurrentUser) {
  if (user.role !== "TECHNICIAN") return null;
  if (!user.activeVehicleId) throw new AppError("Choose the car you are in today.");
  return user.activeVehicleId;
}

export async function receiveAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/receive");
  await runAction(returnTo, async () => {
    const warehouseId = idFrom(formData, "warehouseId", "Warehouse");
    const note = noteFrom(formData);
    const result = await receiveStock({
      organizationId: user.organizationId,
      actorId: user.userId,
      actorName: user.name,
      warehouseId,
      serials: serialGroupsFrom(formData),
      quantities: quantitiesFrom(formData),
      note,
    });
    const received = result.added === 1 ? "Received 1 unit." : `Received ${result.added} units.`;
    const skipped =
      result.skipped.length === 0
        ? ""
        : result.skipped.length === 1
          ? `Skipped ${result.skipped[0]}, already received for this product.`
          : `Skipped ${result.skipped.length} already received for this product.`;
    if (result.added === 0) return skipped;
    return skipped ? `${received} ${skipped}` : received;
  });
}

export async function issueAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/issue");
  await runAction(returnTo, async () => {
    const warehouseId = idFrom(formData, "warehouseId", "Warehouse");
    const vehicleId = assignedVehicle(user) ?? idFrom(formData, "vehicleId", "Vehicle");
    const note = noteFrom(formData);
    await issueStock({
      organizationId: user.organizationId,
      actorId: user.userId,
      actorName: user.name,
      warehouseId,
      vehicleId,
      serialIds: serialIdsFrom(formData),
      quantities: quantitiesFrom(formData),
      note,
    });
    return "Dispatched to the vehicle. This movement is recorded against your name.";
  }, returnTo === "/vehicles" ? vehicleBoardQuery(formData) : returnTo === "/schedule" ? scheduleListQuery(formData) : undefined);
}

export async function useUpAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/vehicles");
  await runAction(returnTo, async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const assigned = assignedVehicle(user);
    if (assigned && vehicleId !== assigned) {
      throw new AppError("You can only use equipment from the car you are in.");
    }
    await useUpStock({
      organizationId: user.organizationId,
      actorId: user.userId,
      actorName: user.name,
      vehicleId,
      serialIds: serialIdsFrom(formData),
      quantities: quantitiesFrom(formData),
      note: noteFrom(formData),
    });
    return "Recorded as used. The place is saved with this movement.";
  }, returnTo === "/vehicles" ? vehicleBoardQuery(formData) : undefined);
}

export async function useFromWarehouseAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/installed");
  await runAction(returnTo, async () => {
    await useFromWarehouse({
      organizationId: user.organizationId,
      actorId: user.userId,
      actorName: user.name,
      warehouseId: idFrom(formData, "warehouseId", "Warehouse"),
      serialIds: serialIdsFrom(formData),
      quantities: quantitiesFrom(formData),
      note: noteFrom(formData),
    });
    return "Recorded as used from the warehouse. It did not go through a vehicle.";
  });
}

export async function installAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/vehicles");
  await runAction(returnTo, async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const assigned = assignedVehicle(user);
    if (assigned && vehicleId !== assigned) {
      throw new AppError("You can only use equipment from the car you are in.");
    }
    await installStock({
      organizationId: user.organizationId,
      actorId: user.userId,
      vehicleId,
      siteId: idFrom(formData, "siteId", "Customer site"),
      serialIds: serialIdsFrom(formData),
      quantities: quantitiesFrom(formData),
      note: noteFrom(formData),
    });
    return "Installed at the customer site. This is recorded against your name.";
  }, returnTo === "/vehicles" ? vehicleBoardQuery(formData) : undefined);
}

export async function takeForTestingAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/vehicles");
  await runAction(returnTo, async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const assigned = assignedVehicle(user);
    if (assigned && vehicleId !== assigned) {
      throw new AppError("You can only use equipment from the car you are in.");
    }
    await takeForTesting({
      organizationId: user.organizationId,
      actorId: user.userId,
      vehicleId,
      serialIds: serialIdsFrom(formData),
      note: noteFrom(formData),
    });
    return "Taken for testing. It stays on the car until the test is finished.";
  }, returnTo === "/vehicles" ? vehicleBoardQuery(formData) : undefined);
}

export async function finishTestingAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/vehicles");
  await runAction(returnTo, async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const assigned = assignedVehicle(user);
    if (assigned && vehicleId !== assigned) {
      throw new AppError("You can only finish a test for equipment on the car you are in.");
    }
    await finishTesting({
      organizationId: user.organizationId,
      actorId: user.userId,
      vehicleId,
      serialIds: serialIdsFrom(formData),
      note: noteFrom(formData),
    });
    return "Testing finished. The unit is available on the car again.";
  }, returnTo === "/vehicles" ? vehicleBoardQuery(formData) : undefined);
}

export async function installHotspotAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/vehicles");
  await runAction(returnTo, async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const assigned = assignedVehicle(user);
    if (assigned && vehicleId !== assigned) {
      throw new AppError("You can only use equipment from the car you are in.");
    }
    await installHotspot({
      organizationId: user.organizationId,
      actorId: user.userId,
      vehicleId,
      hotspotId: idFrom(formData, "hotspotId", "Hotspot"),
      serialIds: serialIdsFrom(formData),
      note: noteFrom(formData),
    });
    return "Installed at the hotspot. It is not tied to a customer.";
  }, returnTo === "/vehicles" ? vehicleBoardQuery(formData) : undefined);
}

export async function installHotspotFromWarehouseAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/hotspots");
  const query = returnTo === "/hotspots" ? hotspotListQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    await installHotspotFromWarehouse({
      organizationId: user.organizationId,
      actorId: user.userId,
      actorName: user.name,
      warehouseId: idFrom(formData, "warehouseId", "Warehouse"),
      hotspotId: idFrom(formData, "hotspotId", "Hotspot"),
      serialIds: serialIdsFrom(formData),
      note: noteFrom(formData),
    });
    return "Installed at the hotspot from the warehouse. It did not go through a vehicle.";
  }, query);
}

export async function upgradeAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/installed");
  const query = returnTo === "/installed" ? installedListQuery(formData) : undefined;
  await runAction(
    returnTo,
    async () => {
      const assigned = assignedVehicle(user);
      await upgradeSite({
        organizationId: user.organizationId,
        actorId: user.userId,
        installedSerialId: idFrom(formData, "serialId", "Installed unit"),
        replacementSerialId: idFrom(formData, "replacementId", "Replacement"),
        vehicleId: assigned ?? undefined,
        note: noteFrom(formData),
      });
      return "Site upgraded. The old unit is back on the car.";
    },
    query,
  );
}

export async function retrieveAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/installed");
  const query = returnTo === "/installed" ? installedListQuery(formData) : returnTo === "/hotspots" ? hotspotListQuery(formData) : undefined;
  await runAction(
    returnTo,
    async () => {
      const assigned = assignedVehicle(user);
      const vehicleId = assigned ?? idFrom(formData, "vehicleId", "Vehicle");
      await retrieveToVehicle({
        organizationId: user.organizationId,
        actorId: user.userId,
        vehicleId,
        serialIds: serialIdsFrom(formData),
        note: noteFrom(formData),
        allowRetired: user.role === "ADMIN",
      });
      return "Retrieved onto the car. Return it to the warehouse when it is back at the store.";
    },
    query,
  );
}

export async function reportStolenAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/hotspots");
  const query = returnTo === "/hotspots" ? hotspotListQuery(formData) : undefined;
  await runAction(
    returnTo,
    async () => {
      if (String(formData.get("confirm") ?? "") !== "yes") {
        throw new AppError("Confirm that this hotspot was stolen");
      }
      const count = await reportHotspotStolen({
        organizationId: user.organizationId,
        actorId: user.userId,
        hotspotId: idFrom(formData, "hotspotId", "Hotspot"),
        note: noteFrom(formData),
      });
      return count === 0 ? "Hotspot marked stolen" : count === 1 ? "Hotspot marked stolen. 1 unit written off." : `Hotspot marked stolen. ${count} units written off.`;
    },
    query,
  );
}

export async function transferAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/vehicles");
  await runAction(returnTo, async () => {
    const fromVehicleId = idFrom(formData, "fromVehicleId", "Vehicle");
    const assigned = assignedVehicle(user);
    if (assigned && fromVehicleId !== assigned) {
      throw new AppError("You can only move equipment from the car you are in.");
    }
    await transferStock({
      organizationId: user.organizationId,
      actorId: user.userId,
      fromVehicleId,
      toVehicleId: idFrom(formData, "toVehicleId", "Destination vehicle"),
      serialIds: serialIdsFrom(formData),
      quantities: quantitiesFrom(formData),
      note: noteFrom(formData),
    });
    return "Moved to the other vehicle. This transfer is recorded against your name.";
  }, returnTo === "/vehicles" ? vehicleBoardQuery(formData) : undefined);
}

export async function returnVehicleAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/returns");
  await runAction(returnTo, async () => {
    const vehicleId = idFrom(formData, "vehicleId", "Vehicle");
    const assigned = assignedVehicle(user);
    if (assigned && vehicleId !== assigned) {
      throw new AppError("You can only return equipment from the car you are in.");
    }
    await returnFromVehicle({
      organizationId: user.organizationId,
      actorId: user.userId,
      vehicleId,
      warehouseId: idFrom(formData, "warehouseId", "Warehouse"),
      serialIds: serialIdsFrom(formData),
      quantities: quantitiesFrom(formData),
      note: noteFrom(formData),
    });
    return "Returned to the warehouse. This movement is recorded against your name.";
  }, returnTo === "/vehicles" ? vehicleBoardQuery(formData) : undefined);
}

export async function returnInstalledAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER", "TECHNICIAN"]);
  const returnTo = returnPath(formData, "/installed");
  const serialIds = serialIdsFrom(formData);
  await runAction(
    returnTo,
    async () => {
      await returnInstalled({
        organizationId: user.organizationId,
        actorId: user.userId,
        warehouseId: idFrom(formData, "warehouseId", "Warehouse"),
        serialIds,
        note: noteFrom(formData),
        allowRetired: user.role === "ADMIN",
      });
      return serialIds.length === 1
        ? "Installed unit returned to the warehouse"
        : `${serialIds.length} installed units returned to the warehouse`;
    },
    installedListQuery(formData),
  );
}

export async function moveWarehouseAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/warehouses");
  const query = returnTo === "/warehouses" ? warehouseViewQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const serialIds = serialIdsFrom(formData);
    const productId = String(formData.get("productId") ?? "").trim();
    const shared = {
      organizationId: user.organizationId,
      actorId: user.userId,
      fromWarehouseId: idFrom(formData, "fromWarehouseId", "Warehouse"),
      toWarehouseId: idFrom(formData, "toWarehouseId", "Destination warehouse"),
      note: noteFrom(formData),
    };
    if (serialIds.length > 1) {
      if (serialIds.length > 200) throw new AppError("Move up to 200 units at a time");
      for (const serialId of serialIds) {
        await moveBetweenWarehouses({ ...shared, serialId, productId: null, quantity: null });
      }
      return `Moved ${serialIds.length} units.`;
    }
    return moveBetweenWarehouses({
      ...shared,
      serialId: serialIds[0] || null,
      productId: productId || null,
      quantity: productId && serialIds.length === 0 ? quantityFrom(formData) : null,
    });
  }, query);
}

export async function adjustAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/warehouses");
  const query = returnTo === "/warehouses" ? warehouseViewQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    const delta = deltaFrom(formData);
    await adjustStock({
      organizationId: user.organizationId,
      actorId: user.userId,
      warehouseId: idFrom(formData, "warehouseId", "Warehouse"),
      productId: idFrom(formData, "productId", "Product"),
      delta,
      note: noteFrom(formData),
    });
    return delta > 0 ? `Added ${delta}` : `Removed ${Math.abs(delta)}`;
  }, query);
}

export async function retireAction(formData: FormData) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const returnTo = returnPath(formData, "/warehouses");
  const query = returnTo === "/installed" ? installedListQuery(formData) : returnTo === "/warehouses" ? warehouseViewQuery(formData) : undefined;
  await runAction(returnTo, async () => {
    if (String(formData.get("confirm") ?? "") !== "yes") {
      throw new AppError("Confirm that this unit should be retired");
    }
    const serialIds = serialIdsFrom(formData);
    if (serialIds.length === 0) throw new AppError("Serial unit is required");
    if (serialIds.length > 200) throw new AppError("Retire up to 200 units at a time");
    const note = noteFrom(formData);
    for (const serialId of serialIds) {
      await retireSerial({
        organizationId: user.organizationId,
        actorId: user.userId,
        serialId,
        note,
      });
    }
    return serialIds.length === 1 ? "Unit retired" : `${serialIds.length} units retired`;
  }, query);
}

export async function correctUsedNoteAction(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/installed");
  await runAction(
    returnTo,
    async () => {
      const serial = await correctUsedNote({
        organizationId: user.organizationId,
        serialId: idFrom(formData, "serialId", "Unit"),
        note: noteFrom(formData),
      });
      return `Note saved for ${serial}`;
    },
    installedListQuery(formData),
  );
}

export async function correctUsedQuantityNoteAction(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/installed");
  await runAction(
    returnTo,
    async () => {
      await correctUsedQuantityNote({
        organizationId: user.organizationId,
        movementId: idFrom(formData, "movementId", "Used quantity"),
        note: noteFrom(formData),
      });
      return "Note saved";
    },
    installedListQuery(formData),
  );
}

export async function restoreUsedQuantityAction(formData: FormData) {
  const user = await requireRole(["ADMIN"]);
  const returnTo = returnPath(formData, "/installed");
  await runAction(
    returnTo,
    async () => {
      await restoreUsedQuantity({
        organizationId: user.organizationId,
        actorId: user.userId,
        movementId: idFrom(formData, "movementId", "Used quantity"),
        note: noteFrom(formData),
      });
      return "Quantity put back. The note says what was actually used.";
    },
    installedListQuery(formData),
  );
}
