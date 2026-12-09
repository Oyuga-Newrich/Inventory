import Link from "next/link";
import { createVehicle, deleteVehicle, selectVehicle } from "@/actions/catalog";
import { finishTestingAction, returnVehicleAction, transferAction } from "@/actions/stock";
import { JobForm } from "@/components/job-form";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Field, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const organizationId = user.organizationId;
  const canAddVehicle = user.role === "ADMIN" || user.role === "STOREKEEPER";
  const isTechnician = user.role === "TECHNICIAN";

  const [vehicles, serials, balances, sites, warehouses, hotspots] = await Promise.all([
    prisma.vehicle.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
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
    prisma.hotspot.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
  ]);

  const myVehicle = isTechnician ? (vehicles.find((vehicle) => vehicle.id === user.activeVehicleId) ?? null) : null;
  const visibleVehicles = isTechnician ? (myVehicle ? [myVehicle] : []) : vehicles;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={isTechnician ? "My car" : "Vehicles"}
        description={
          isTechnician
            ? myVehicle
              ? `You are in ${myVehicle.name} · ${myVehicle.plate}. Record an installation, a test, or a hotspot from this car. Sign-in ends at the end of the day.`
              : "Sign-in ends at the end of the day. Choose the car you are in now before you continue."
            : "Equipment stays on a vehicle until it is installed, taken for testing, or put on a hotspot. Your name is stored on each job."
        }
      />
      <Flash error={params.error} ok={params.ok} />

      {canAddVehicle ? (
        <Card title="Add vehicle">
          <form action={createVehicle} className="grid gap-3 md:grid-cols-3 md:items-end">
            <input type="hidden" name="returnTo" value="/vehicles" />
            <Field label="Name">
              <input name="name" required className={inputClass} placeholder="Van 2" />
            </Field>
            <Field label="Plate">
              <input name="plate" required className={`${inputClass} font-mono`} placeholder="KDA 123A" />
            </Field>
            <SubmitButton>Add vehicle</SubmitButton>
          </form>
        </Card>
      ) : null}

      {isTechnician ? (
        <Card title={myVehicle ? "Switch car" : "Choose your car"}>
          {vehicles.length === 0 ? (
            <p className="text-sm text-ink-soft">No vehicles yet. Ask an admin or storekeeper to add the cars.</p>
          ) : (
            <form action={selectVehicle} className="grid max-w-md gap-3">
              <input type="hidden" name="returnTo" value="/vehicles" />
              <Field label="Car">
                <select name="vehicleId" required className={inputClass} defaultValue={myVehicle?.id ?? vehicles[0]?.id}>
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id}>
                      {vehicle.name} · {vehicle.plate}
                    </option>
                  ))}
                </select>
              </Field>
              <p className="text-sm text-ink-soft">
                You only see equipment on the car you choose. You can still move gear onto another car, and you pick again the next time you sign in.
              </p>
              <div>
                <SubmitButton>{myVehicle ? "Switch car" : "Use this car"}</SubmitButton>
              </div>
            </form>
          )}
        </Card>
      ) : null}

      {vehicles.length === 0 && !isTechnician ? (
        <Empty>
          {canAddVehicle
            ? "No vehicles yet. Add the cars that carry field equipment."
            : "No vehicles yet. Ask an admin or storekeeper to add the cars."}
        </Empty>
      ) : null}

      {sites.length === 0 && vehicles.length > 0 ? (
        <p className="text-sm text-ink-soft">
          No customer sites yet.{" "}
          <Link href="/customers" className="font-medium text-pine">
            Add the customer and site
          </Link>{" "}
          before recording where equipment was used.
        </p>
      ) : null}

      {visibleVehicles.map((vehicle) => {
        const held = serials.filter((serial) => serial.vehicleId === vehicle.id && serial.status === "ON_VEHICLE");
        const testing = serials.filter((serial) => serial.vehicleId === vehicle.id && serial.status === "TESTING");
        const qty = balances.filter((balance) => balance.holderId === vehicle.id);
        const empty = held.length === 0 && qty.length === 0 && testing.length === 0;
        const otherVehicles = vehicles.filter((candidate) => candidate.id !== vehicle.id);
        return (
          <Card key={vehicle.id} title={`${vehicle.name} · ${vehicle.plate}`}>
            {empty ? (
              <Empty>Nothing is loaded on this vehicle.</Empty>
            ) : (
              <div className="grid gap-4">
                {held.length > 0 || qty.length > 0 ? (
                  <div>
                    <h3 className="mb-2 text-sm font-medium">Available</h3>
                    <StockList serials={held} balances={qty} hideQuantity={isTechnician} />
                  </div>
                ) : null}
                {testing.length > 0 ? (
                  <form action={finishTestingAction} className="grid gap-3">
                    <h3 className="text-sm font-medium">Out for testing</h3>
                    <input type="hidden" name="returnTo" value="/vehicles" />
                    <input type="hidden" name="vehicleId" value={vehicle.id} />
                    {testing.map((serial) => (
                      <label key={serial.id} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" name="serialId" value={serial.id} className="size-4" />
                        <span className="font-mono text-xs">{serial.serialNumber}</span>
                        <span>{serial.product.name}</span>
                      </label>
                    ))}
                    <Field label="Note">
                      <input name="note" className={inputClass} placeholder="Testing finished" />
                    </Field>
                    <div>
                      <SubmitButton tone="ghost">Testing finished</SubmitButton>
                    </div>
                  </form>
                ) : null}
              </div>
            )}
            {held.length === 0 && qty.length === 0 && testing.length === 0 ? null : (
              <div className="mt-6 grid gap-6 lg:grid-cols-2">
                {held.length === 0 && qty.length === 0 ? (
                  <p className="text-sm text-ink-soft">Finish the test before this equipment can be installed.</p>
                ) : (
                <JobForm
                  vehicleId={vehicle.id}
                  serials={held.map((serial) => ({
                    id: serial.id,
                    serialNumber: serial.serialNumber,
                    productName: serial.product.name,
                  }))}
                  balances={qty.map((balance) => ({
                    id: balance.id,
                    productId: balance.productId,
                    quantity: balance.quantity,
                    productName: balance.product.name,
                    unit: balance.product.unit,
                  }))}
                  sites={sites.map((site) => ({ id: site.id, label: `${site.customer.name} — ${site.name}` }))}
                  hotspots={hotspots.map((hotspot) => ({
                    id: hotspot.id,
                    label: hotspot.address ? `${hotspot.name} — ${hotspot.address}` : hotspot.name,
                  }))}
                  hideQuantity={isTechnician}
                />
                )}

                <div className="grid gap-6">
                  {otherVehicles.length > 0 && (held.length > 0 || testing.length > 0 || qty.length > 0) ? (
                    <form action={transferAction} className="grid gap-3">
                      <h3 className="text-sm font-medium">Move to another vehicle</h3>
                      <input type="hidden" name="returnTo" value="/vehicles" />
                      <input type="hidden" name="fromVehicleId" value={vehicle.id} />
                      <StockChoices serials={[...held, ...testing]} balances={qty} hideQuantity={isTechnician} />
                      <Field label="Destination">
                        <select name="toVehicleId" className={inputClass} defaultValue={otherVehicles[0]?.id}>
                          {otherVehicles.map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {candidate.name} · {candidate.plate}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Note">
                        <input name="note" className={inputClass} placeholder="Car breakdown or swap" />
                      </Field>
                      <div>
                        <SubmitButton tone="ghost">Move equipment</SubmitButton>
                      </div>
                    </form>
                  ) : (
                    <p className="text-sm text-ink-soft">Add another vehicle before you can move equipment between cars.</p>
                  )}

                  {held.length === 0 && qty.length === 0 ? null : (
                  <form action={returnVehicleAction} className="grid gap-3">
                    <h3 className="text-sm font-medium">Return unused stock</h3>
                    <input type="hidden" name="returnTo" value="/vehicles" />
                    <input type="hidden" name="vehicleId" value={vehicle.id} />
                    <StockChoices serials={held} balances={qty} hideQuantity={isTechnician} />
                    <Field label="Warehouse">
                      <select name="warehouseId" className={inputClass} defaultValue={warehouses[0]?.id}>
                        {warehouses.map((warehouse) => (
                          <option key={warehouse.id} value={warehouse.id}>
                            {warehouse.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Note">
                      <input name="note" className={inputClass} />
                    </Field>
                    <div>
                      <SubmitButton tone="ghost">Return to warehouse</SubmitButton>
                    </div>
                  </form>
                  )}
                </div>
              </div>
            )}
            {user.role === "ADMIN" ? (
              <form action={deleteVehicle} className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-4">
                <input type="hidden" name="returnTo" value="/vehicles" />
                <input type="hidden" name="vehicleId" value={vehicle.id} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="confirm" value="yes" required className="size-4" />
                  Delete this vehicle
                </label>
                <SubmitButton tone="danger">Delete</SubmitButton>
              </form>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

function StockList({
  serials,
  balances,
  hideQuantity = false,
}: {
  serials: { id: string; serialNumber: string; product: { name: string } }[];
  balances: { id: string; quantity: number; product: { name: string; unit: string } }[];
  hideQuantity?: boolean;
}) {
  return (
    <ul className="grid gap-1 text-sm">
      {serials.map((serial) => (
        <li key={serial.id}>
          <span className="font-mono text-xs">{serial.serialNumber}</span> · {serial.product.name}
        </li>
      ))}
      {balances.map((balance) => (
        <li key={balance.id}>
          {hideQuantity ? balance.product.name : `${balance.quantity} ${balance.product.unit} · ${balance.product.name}`}
        </li>
      ))}
    </ul>
  );
}

function StockChoices({
  serials,
  balances,
  hideQuantity = false,
}: {
  serials: { id: string; serialNumber: string; product: { name: string } }[];
  balances: { id: string; quantity: number; productId: string; product: { name: string; unit: string } }[];
  hideQuantity?: boolean;
}) {
  return (
    <div className="grid gap-2">
      {serials.map((serial) => (
        <label key={serial.id} className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="serialId" value={serial.id} />
          <span className="font-mono text-xs">{serial.serialNumber}</span>
          <span>{serial.product.name}</span>
        </label>
      ))}
      {balances.map((balance) => (
        <label key={balance.id} className="grid gap-1 text-sm sm:grid-cols-[1fr_120px] sm:items-center">
          <span>
            {hideQuantity
              ? balance.product.name
              : `${balance.product.name} (${balance.quantity} ${balance.product.unit})`}
          </span>
          <input
            name={`qty_${balance.productId}`}
            type="number"
            min={0}
            max={balance.quantity}
            placeholder="Qty"
            className={inputClass}
          />
        </label>
      ))}
    </div>
  );
}
