import { createWarehouse, deleteWarehouse } from "@/actions/catalog";
import { adjustAction, moveWarehouseAction, retireAction } from "@/actions/stock";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Field, Flash, PageHeader, StatusBadge, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { STATUS_LABEL } from "@/lib/labels";
import { requireRole } from "@/lib/session";

export default async function WarehousesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["ADMIN", "STOREKEEPER"]);
  const params = await searchParams;
  const organizationId = user.organizationId;

  const [warehouses, serials, balances, vehicles] = await Promise.all([
    prisma.warehouse.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.serialUnit.findMany({
      where: { organizationId, status: { in: ["IN_STOCK", "ON_VEHICLE"] } },
      include: { product: true, vehicle: true },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId },
      include: { product: true },
    }),
    prisma.vehicle.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
    }),
  ]);

  const onVehicles = serials.filter((serial) => serial.status === "ON_VEHICLE");

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Warehouses"
        description="On-hand serials and bulk quantities. Move them to another warehouse. What is loaded on each vehicle is listed below."
      />
      <Flash error={params.error} ok={params.ok} />
      {user.role === "ADMIN" ? (
        <Card title="Add warehouse">
          <form action={createWarehouse} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <input type="hidden" name="returnTo" value="/warehouses" />
            <div className="sm:w-72">
              <Field label="Name">
                <input name="name" required className={inputClass} placeholder="West depot" />
              </Field>
            </div>
            <SubmitButton>Add warehouse</SubmitButton>
          </form>
        </Card>
      ) : null}

      {warehouses.map((warehouse) => {
        const warehouseSerials = serials.filter((serial) => serial.warehouseId === warehouse.id);
        const warehouseBalances = balances.filter(
          (balance) => balance.holderType === "WAREHOUSE" && balance.holderId === warehouse.id,
        );
        const otherWarehouses = warehouses.filter((item) => item.id !== warehouse.id);
        return (
          <Card key={warehouse.id} title={warehouse.name}>
            {otherWarehouses.length === 0 ? (
              <p className="mb-4 text-sm text-ink-soft">Add another warehouse before you can move stock.</p>
            ) : null}
            <h3 className="mb-2 text-sm font-medium">Serial units</h3>
            {warehouseSerials.length === 0 ? (
              <Empty>No serialized equipment in this warehouse.</Empty>
            ) : (
              <>
              <ul className="grid gap-3 md:hidden">
                {warehouseSerials.map((serial) => (
                  <li key={serial.id} className="rounded-lg border border-line px-3 py-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs">{serial.serialNumber}</p>
                        <p className="mt-1">{serial.product.name}</p>
                      </div>
                      <StatusBadge status={serial.status} label={STATUS_LABEL[serial.status]} />
                    </div>
                    <form action={retireAction} className="mt-3 grid gap-2">
                      <input type="hidden" name="returnTo" value="/warehouses" />
                      <input type="hidden" name="serialId" value={serial.id} />
                      <input name="note" required placeholder="Reason" className={inputClass} />
                      <label className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="confirm" value="yes" required className="size-4" />
                        Confirm retire
                      </label>
                      <SubmitButton tone="danger">Retire</SubmitButton>
                    </form>
                    {otherWarehouses.length > 0 ? (
                      <form action={moveWarehouseAction} className="mt-3 grid gap-2">
                        <input type="hidden" name="returnTo" value="/warehouses" />
                        <input type="hidden" name="fromWarehouseId" value={warehouse.id} />
                        <input type="hidden" name="serialId" value={serial.id} />
                        <WarehouseDestination warehouses={otherWarehouses} />
                        <SubmitButton>Move</SubmitButton>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-ink-soft">
                    <tr>
                      <th className="py-2 font-medium">Serial</th>
                      <th className="py-2 font-medium">Product</th>
                      <th className="py-2 font-medium">Status</th>
                      <th className="py-2 font-medium">Move</th>
                      <th className="py-2 font-medium">Retire</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warehouseSerials.map((serial) => (
                      <tr key={serial.id} className="border-t border-line">
                        <td className="py-2 font-mono text-xs">{serial.serialNumber}</td>
                        <td className="py-2">{serial.product.name}</td>
                        <td className="py-2">
                          <StatusBadge status={serial.status} label={STATUS_LABEL[serial.status]} />
                        </td>
                        <td className="py-2">
                          {otherWarehouses.length > 0 ? (
                            <form action={moveWarehouseAction} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="returnTo" value="/warehouses" />
                              <input type="hidden" name="fromWarehouseId" value={warehouse.id} />
                              <input type="hidden" name="serialId" value={serial.id} />
                              <WarehouseDestination warehouses={otherWarehouses} />
                              <SubmitButton>Move</SubmitButton>
                            </form>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-2">
                          <form action={retireAction} className="flex flex-wrap items-center gap-2">
                            <input type="hidden" name="returnTo" value="/warehouses" />
                            <input type="hidden" name="serialId" value={serial.id} />
                            <input name="note" required placeholder="Reason" className={`${inputClass} w-36`} />
                            <label className="flex items-center gap-1 text-xs">
                              <input type="checkbox" name="confirm" value="yes" required />
                              Confirm
                            </label>
                            <SubmitButton tone="danger">Retire</SubmitButton>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}

            <h3 className="mb-2 mt-6 text-sm font-medium">Bulk quantities</h3>
            {warehouseBalances.length === 0 ? (
              <Empty>No bulk stock in this warehouse.</Empty>
            ) : (
              <>
              <ul className="grid gap-3 md:hidden">
                {warehouseBalances.map((balance) => (
                  <li key={balance.id} className="rounded-lg border border-line px-3 py-3 text-sm">
                    <p className="font-medium">{balance.product.name}</p>
                    {balance.product.sku ? (
                      <p className="mt-0.5 font-mono text-xs text-ink-soft">{balance.product.sku}</p>
                    ) : null}
                    <p className="mt-1">
                      {balance.quantity} {balance.product.unit} on hand
                    </p>
                    <form action={adjustAction} className="mt-3 grid gap-2">
                      <input type="hidden" name="returnTo" value="/warehouses" />
                      <input type="hidden" name="warehouseId" value={warehouse.id} />
                      <input type="hidden" name="productId" value={balance.productId} />
                      <input name="delta" required placeholder="+5 or -2" className={inputClass} />
                      <input name="note" required placeholder="Reason" className={inputClass} />
                      <SubmitButton tone="ghost">Apply</SubmitButton>
                    </form>
                    {otherWarehouses.length > 0 ? (
                      <form action={moveWarehouseAction} className="mt-3 grid gap-2">
                        <input type="hidden" name="returnTo" value="/warehouses" />
                        <input type="hidden" name="fromWarehouseId" value={warehouse.id} />
                        <input type="hidden" name="productId" value={balance.productId} />
                        <input name="quantity" type="number" min={1} required placeholder="Quantity" className={inputClass} />
                        <WarehouseDestination warehouses={otherWarehouses} />
                        <SubmitButton>Move</SubmitButton>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-ink-soft">
                    <tr>
                      <th className="py-2 font-medium">Product</th>
                      <th className="py-2 font-medium">On hand</th>
                      <th className="py-2 font-medium">Move</th>
                      <th className="py-2 font-medium">Adjust</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warehouseBalances.map((balance) => (
                      <tr key={balance.id} className="border-t border-line">
                        <td className="py-2">
                          {balance.product.name}
                          {balance.product.sku ? (
                            <span className="ml-2 font-mono text-xs text-ink-soft">{balance.product.sku}</span>
                          ) : null}
                        </td>
                        <td className="py-2">
                          {balance.quantity} {balance.product.unit}
                        </td>
                        <td className="py-2">
                          {otherWarehouses.length > 0 ? (
                            <form action={moveWarehouseAction} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="returnTo" value="/warehouses" />
                              <input type="hidden" name="fromWarehouseId" value={warehouse.id} />
                              <input type="hidden" name="productId" value={balance.productId} />
                              <input name="quantity" type="number" min={1} required placeholder="Qty" className={`${inputClass} w-20`} />
                              <WarehouseDestination warehouses={otherWarehouses} />
                              <SubmitButton>Move</SubmitButton>
                            </form>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-2">
                          <form action={adjustAction} className="flex flex-wrap items-center gap-2">
                            <input type="hidden" name="returnTo" value="/warehouses" />
                            <input type="hidden" name="warehouseId" value={warehouse.id} />
                            <input type="hidden" name="productId" value={balance.productId} />
                            <input name="delta" required placeholder="+5 or -2" className={`${inputClass} w-28`} />
                            <input name="note" required placeholder="Reason" className={`${inputClass} w-40`} />
                            <SubmitButton tone="ghost">Apply</SubmitButton>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
            {user.role === "ADMIN" ? <DeleteWarehouseForm warehouseId={warehouse.id} /> : null}
          </Card>
        );
      })}

      <Card title="On vehicles">
        {onVehicles.length === 0 && balances.every((balance) => balance.holderType !== "VEHICLE") ? (
          <Empty>No stock is loaded on a vehicle.</Empty>
        ) : (
          <div className="grid gap-4">
            {vehicles.map((vehicle) => {
              const held = onVehicles.filter((serial) => serial.vehicleId === vehicle.id);
              const qty = balances.filter(
                (balance) => balance.holderType === "VEHICLE" && balance.holderId === vehicle.id,
              );
              if (held.length === 0 && qty.length === 0) return null;
              return (
                <div key={vehicle.id}>
                  <p className="text-sm font-medium">
                    {vehicle.name} · {vehicle.plate}
                  </p>
                  <ul className="mt-1 text-sm text-ink-soft">
                    {held.map((serial) => (
                      <li key={serial.id}>
                        <span className="font-mono text-xs text-ink">{serial.serialNumber}</span> · {serial.product.name}
                      </li>
                    ))}
                    {qty.map((balance) => (
                      <li key={balance.id}>
                        {balance.quantity} {balance.product.unit} · {balance.product.name}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

function WarehouseDestination({ warehouses }: { warehouses: { id: string; name: string }[] }) {
  return (
    <select name="toWarehouseId" className={inputClass} defaultValue={warehouses[0]?.id}>
      {warehouses.map((warehouse) => (
        <option key={warehouse.id} value={warehouse.id}>
          {warehouse.name}
        </option>
      ))}
    </select>
  );
}

function DeleteWarehouseForm({ warehouseId }: { warehouseId: string }) {
  return (
    <form action={deleteWarehouse} className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-4">
      <input type="hidden" name="returnTo" value="/warehouses" />
      <input type="hidden" name="warehouseId" value={warehouseId} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirm" value="yes" required className="size-4" />
        Delete this warehouse
      </label>
      <SubmitButton tone="danger">Delete</SubmitButton>
    </form>
  );
}
