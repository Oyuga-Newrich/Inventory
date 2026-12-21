import Link from "next/link";
import type { Prisma } from "@prisma/client";
import {
  correctUsedNoteAction,
  correctUsedQuantityNoteAction,
  restoreUsedQuantityAction,
  retireAction,
  retrieveAction,
  returnInstalledAction,
  upgradeAction,
} from "@/actions/stock";
import { TechnicianInstalls } from "@/components/technician-installs";
import { WarehouseUseForm } from "@/components/warehouse-use-form";
import { ChoiceField } from "@/components/choice-field";
import { SelectPage } from "@/components/select-page";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Field, Flash, PageHeader, StatusBadge, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { actorLabel, formatWhen, productLabel } from "@/lib/labels";
import { requireUser } from "@/lib/session";

const PAGE_SIZE = 25;
const unitColumns = "md:grid-cols-[auto_minmax(0,1.15fr)_minmax(0,0.75fr)_minmax(0,0.8fr)_minmax(0,1fr)_auto] md:gap-3";

type InstalledFilters = {
  q: string;
  product: string;
  site: string;
  page: number;
  id: string;
};

export default async function InstalledPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; q?: string; product?: string; site?: string; page?: string; id?: string; all?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  if (user.role === "TECHNICIAN" && params.all !== "1") {
    return <TechnicianInstalls error={params.error} ok={params.ok} />;
  }
  const organizationId = user.organizationId;
  const filters = readFilters(params);
  const where = installedWhere(organizationId, filters);
  const canRetire = user.role === "ADMIN" || user.role === "STOREKEEPER";
  const canRecordDirect = user.role === "ADMIN" || user.role === "NOC" || user.role === "STOREKEEPER";
  const canCorrect = user.role === "ADMIN";
  const isTechnician = user.role === "TECHNICIAN";
  const viewOnly = user.role === "NOC";

  const [products, sites, warehouses, vehicles, replacements, total, retiredCount, selected, usedQuantity, catalog, stockSerials, stockBalances] = await Promise.all([
    prisma.product.findMany({
      where: { organizationId, tracking: "SERIAL" },
      orderBy: { name: "asc" },
      select: { id: true, sku: true, name: true },
    }),
    prisma.site.findMany({
      where: { organizationId, serials: { some: { status: "INSTALLED" } } },
      distinct: ["name"],
      select: { name: true },
      orderBy: { name: "asc" },
    }),
    prisma.warehouse.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.vehicle.findMany({ where: { organizationId }, orderBy: { name: "asc" } }),
    prisma.serialUnit.findMany({
      where: {
        organizationId,
        status: "ON_VEHICLE",
        ...(isTechnician ? { vehicleId: user.activeVehicleId ?? "" } : {}),
      },
      include: { product: true, vehicle: true },
      orderBy: { serialNumber: "asc" },
    }),
    prisma.serialUnit.count({ where }),
    prisma.serialUnit.count({ where: { ...where, status: "RETIRED" } }),
    filters.id
      ? prisma.serialUnit.findFirst({
          where: { id: filters.id, organizationId, status: { in: ["INSTALLED", "RETIRED"] } },
          include: {
            product: true,
            site: { include: { customer: true } },
            movements: { orderBy: { createdAt: "desc" }, take: 1, select: { note: true } },
          },
        })
      : Promise.resolve(null),
    prisma.movement.findMany({
      where: { organizationId, type: "USE", serialUnitId: null, toHolderType: null },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { product: true, actor: true, job: { select: { title: true, location: true, customer: { select: { name: true } } } } },
    }),
    prisma.product.findMany({
      where: { organizationId },
      orderBy: { name: "asc" },
      select: { id: true, sku: true, name: true, category: true, tracking: true, unit: true },
    }),
    prisma.serialUnit.findMany({
      where: { organizationId, status: "IN_STOCK", warehouseId: { not: null } },
      orderBy: { serialNumber: "asc" },
      select: { id: true, serialNumber: true, productId: true, warehouseId: true },
    }),
    prisma.stockBalance.findMany({
      where: { organizationId, holderType: "WAREHOUSE", quantity: { gt: 0 } },
      select: { productId: true, holderId: true, quantity: true },
    }),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const view: InstalledFilters = { ...filters, page, id: selected?.id ?? "" };
  const units = await prisma.serialUnit.findMany({
    where,
    orderBy: [{ serialNumber: "asc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: {
      product: true,
      site: { include: { customer: true } },
      movements: { orderBy: { createdAt: "desc" }, take: 1, select: { note: true } },
    },
  });

  const filtering = Boolean(view.q || view.product || view.site);
  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, total);

  return (
    <div>
      <PageHeader
        title="Used units"
        description="Units at a customer, units used with a reason or a place and no customer, and retired units. Retired units stay here so they can be counted with what was used. An admin can correct a wrong entry, bring the equipment back, and note which one was used."
      />
      <Flash error={params.error} ok={params.ok} />
      {canRecordDirect ? (
        <div className="mb-6">
          <WarehouseUseForm
            products={catalog}
            warehouses={warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name }))}
            serials={stockSerials.flatMap((serial) =>
              serial.warehouseId ? [{ id: serial.id, serialNumber: serial.serialNumber, productId: serial.productId, warehouseId: serial.warehouseId }] : [],
            )}
            balances={stockBalances.map((balance) => ({
              productId: balance.productId,
              warehouseId: balance.holderId,
              quantity: balance.quantity,
            }))}
          />
        </div>
      ) : null}
      <div className="grid gap-6">
        <Card title="Find a unit">
          <form method="get" action="/installed" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <Field label="Search">
              <input
                name="q"
                defaultValue={view.q}
                className={inputClass}
                placeholder="Serial, product, customer, site, or reason"
                autoComplete="off"
              />
            </Field>
            <Field label="Product">
              <ChoiceField
                name="product"
                label="Product"
                defaultValue={view.product}
                options={[{ value: "", label: "Any product" }, ...products.map((product) => ({ value: product.id, label: productLabel(product) }))]}
              />
            </Field>
            <Field label="Site">
              <ChoiceField
                name="site"
                label="Site"
                defaultValue={view.site}
                options={[{ value: "", label: "Any site" }, ...sites.map((site) => ({ value: site.name, label: site.name }))]}
              />
            </Field>
            <div className="flex gap-2">
              <button
                type="submit"
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-md bg-pine px-4 py-2.5 text-base font-medium text-white hover:bg-pine-dark md:min-h-0 md:py-2 md:text-sm"
              >
                Apply
              </button>
              {filtering ? (
                <Link
                  href="/installed"
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-card px-4 py-2.5 text-base font-medium text-ink md:min-h-0 md:py-2 md:text-sm"
                >
                  Clear
                </Link>
              ) : null}
            </div>
          </form>
        </Card>

        <div className={selected ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]" : "grid gap-6"}>
          {selected ? (
            <div className="min-w-0 lg:order-2 lg:sticky lg:top-6">
              <Card
                title={selected.serialNumber}
                action={
                  <Link href={installedHref({ ...view, id: "" })} className="text-sm font-medium text-pine">
                    Close
                  </Link>
                }
              >
                <p className="text-sm">{selected.product.name}</p>
                {selected.status === "RETIRED" ? (
                  <p className="mt-2">
                    <StatusBadge status="RETIRED" label="Retired" />
                  </p>
                ) : null}
                <p className="mt-1 text-sm text-ink-soft">
                  {selected.status === "RETIRED"
                    ? `Retired. ${selected.movements[0]?.note || "No reason recorded"}`
                    : selected.site
                      ? `${selected.site.customer.name} — ${selected.site.name}`
                      : `No customer. ${selected.movements[0]?.note || "No reason recorded"}`}
                </p>
                {selected.status === "RETIRED" && !canCorrect ? (
                  <p className="mt-4 text-sm text-ink-soft">Retired units stay on this list so they can be counted with used equipment.</p>
                ) : null}
                {canCorrect ? (
                  <CorrectUsed
                    serialId={selected.id}
                    note={selected.movements[0]?.note ?? ""}
                    filters={view}
                    warehouses={warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name }))}
                    vehicles={vehicles.map((vehicle) => ({ id: vehicle.id, name: vehicle.name, plate: vehicle.plate }))}
                  />
                ) : null}
                {selected.status === "RETIRED" || viewOnly ? null : (
                  <>
                    {selected.site ? (
                    <form action={upgradeAction} className="mt-4 grid gap-3 border-t border-line pt-4">
                      <h3 className="text-sm font-medium">Upgrade this site</h3>
                      <KeepFilters filters={view} />
                      <input type="hidden" name="serialId" value={selected.id} />
                      {replacements.length === 0 ? (
                        <p className="text-sm text-ink-soft">Put the replacement on a car before upgrading this site.</p>
                      ) : (
                        <>
                          <Field label="Replacement from the car">
                            <ChoiceField
                              name="replacementId"
                              label="Replacement from the car"
                              defaultValue={replacements[0]?.id ?? ""}
                              options={replacements.map((unit) => ({
                                value: unit.id,
                                label: `${unit.serialNumber} · ${unit.product.name}${isTechnician || !unit.vehicle ? "" : ` · ${unit.vehicle.name}`}`,
                              }))}
                            />
                          </Field>
                          <Field label="Note">
                            <input name="note" className={inputClass} placeholder="What changed at the site" />
                          </Field>
                          <div>
                            <SubmitButton>Upgrade this site</SubmitButton>
                          </div>
                        </>
                      )}
                    </form>
                    ) : null}
                    {canRetire ? (
                      <form action={retireAction} className="mt-4 grid gap-3">
                        <KeepFilters filters={view} />
                        <input type="hidden" name="serialId" value={selected.id} />
                        <Field label="Reason">
                          <input name="note" required className={inputClass} placeholder="Why this unit is leaving service" />
                        </Field>
                        <label className="flex items-center gap-2 text-sm">
                          <input type="checkbox" name="confirm" value="yes" required className="size-4" />
                          Confirm retire
                        </label>
                        <div>
                          <SubmitButton tone="danger">Retire</SubmitButton>
                        </div>
                      </form>
                    ) : (
                      <p className="mt-4 text-sm text-ink-soft">Tick this unit in the list to bring it back onto your car.</p>
                    )}
                  </>
                )}
              </Card>
            </div>
          ) : null}

          <div className="min-w-0">
          <Card title={total === 1 ? "1 used unit" : `${total} used units`}>
            {retiredCount > 0 ? (
              <p className="mb-3 text-sm text-ink-soft">
                {total - retiredCount} used · {retiredCount} retired
              </p>
            ) : null}
            {units.length === 0 ? (
              <Empty>
                {filtering ? "No used units match these filters." : "No serial equipment has been used yet."}
              </Empty>
            ) : (
              <form action={viewOnly ? undefined : isTechnician ? retrieveAction : returnInstalledAction} className="grid gap-4">
                <KeepFilters filters={{ ...view, id: "" }} />
                {viewOnly || (units.every((unit) => unit.status === "RETIRED") && !canCorrect) ? null : isTechnician ? (
                  <div className="grid gap-3 border-b border-line pb-4 md:grid-cols-[1fr_auto] md:items-end">
                    <Field label="Note">
                      <input name="note" className={inputClass} placeholder="Retrieved from the site" />
                    </Field>
                    <SubmitButton>Retrieve to my car</SubmitButton>
                  </div>
                ) : warehouses.length === 0 ? (
                  <p className="text-sm text-ink-soft">Add a warehouse before you can return units.</p>
                ) : (
                  <div className="grid gap-3 border-b border-line pb-4">
                    <div className="grid gap-3 md:grid-cols-2">
                      <Field label="Warehouse">
                        <ChoiceField
                          name="warehouseId"
                          label="Warehouse"
                          defaultValue={warehouses[0]?.id ?? ""}
                          options={warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))}
                        />
                      </Field>
                      {vehicles.length > 0 ? (
                        <Field label="Car, if retrieving">
                          <ChoiceField
                            name="vehicleId"
                            label="Car, if retrieving"
                            defaultValue={vehicles[0]?.id ?? ""}
                            options={vehicles.map((vehicle) => ({ value: vehicle.id, label: `${vehicle.name} · ${vehicle.plate}` }))}
                          />
                        </Field>
                      ) : null}
                    </div>
                    <Field label="Note">
                      <input
                        name="note"
                        className={inputClass}
                        placeholder={canCorrect ? "If this was a wrong entry, note which unit was used" : undefined}
                      />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      <SubmitButton>Return to warehouse</SubmitButton>
                      {vehicles.length > 0 ? (
                        <SubmitButton formAction={retrieveAction} tone="ghost">
                          Retrieve to car
                        </SubmitButton>
                      ) : null}
                    </div>
                  </div>
                )}
                {units.some((unit) => unit.status === "INSTALLED" || (canCorrect && unit.status === "RETIRED")) ? <SelectPage /> : null}
                <div className={`hidden px-3 text-xs font-medium uppercase tracking-wide text-ink-soft md:grid ${unitColumns}`}>
                  <span />
                  <span>Serial</span>
                  <span>Product</span>
                  <span>Customer</span>
                  <span>Where or why</span>
                  <span />
                </div>
                <ul className="grid gap-2">
                  {units.map((unit) => {
                    const open = unit.id === view.id;
                    return (
                      <li
                        key={unit.id}
                        className={`min-w-0 overflow-hidden rounded-lg border px-3 py-3 text-sm md:grid md:items-center ${unitColumns} ${
                          open ? "border-pine bg-pine/10" : "border-line"
                        }`}
                      >
                        <div className="flex items-start gap-3 md:contents">
                          {viewOnly || (unit.status === "RETIRED" && !canCorrect) ? (
                            <span className="hidden md:block" />
                          ) : (
                            <input type="checkbox" name="serialId" value={unit.id} aria-label={unit.serialNumber} className="mt-0.5 size-4 shrink-0 md:mt-0" />
                          )}
                          <div className="min-w-0 md:contents">
                            <p className="flex min-w-0 items-center gap-2">
                              <span className="truncate font-mono text-xs md:text-sm">{unit.serialNumber}</span>
                              {unit.status === "RETIRED" ? <StatusBadge status="RETIRED" label="Retired" /> : null}
                            </p>
                            <p className="mt-1 min-w-0 truncate md:mt-0">{unit.product.name}</p>
                            <p className="mt-1 text-ink-soft md:hidden">
                              {unit.status === "RETIRED"
                                ? `Retired. ${unit.movements[0]?.note || "No reason recorded"}`
                                : unit.site
                                  ? `${unit.site.customer.name} — ${unit.site.name}`
                                  : `No customer. ${unit.movements[0]?.note || "No reason recorded"}`}
                            </p>
                            <p className="hidden min-w-0 truncate text-ink-soft md:block">{unit.site?.customer.name ?? "—"}</p>
                            <p className="hidden min-w-0 truncate text-ink-soft md:block">
                              {unit.status === "RETIRED" ? unit.movements[0]?.note || "Retired" : unit.site?.name || unit.movements[0]?.note || "—"}
                            </p>
                          </div>
                        </div>
                        <Link href={installedHref({ ...view, id: unit.id })} className="mt-2 inline-block shrink-0 font-medium text-pine md:mt-0 md:text-right">
                          {viewOnly || unit.status === "RETIRED" ? "Open" : "Upgrade"}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <p className="text-ink-soft">
                    Showing {start}–{end} of {total}
                  </p>
                  {pageCount > 1 ? (
                    <div className="flex items-center gap-3">
                      {page > 1 ? (
                        <Link href={installedHref({ ...view, page: page - 1 })} className="font-medium text-pine">
                          Previous
                        </Link>
                      ) : (
                        <span className="text-ink-soft">Previous</span>
                      )}
                      <span className="text-ink-soft">
                        Page {page} of {pageCount}
                      </span>
                      {page < pageCount ? (
                        <Link href={installedHref({ ...view, page: page + 1 })} className="font-medium text-pine">
                          Next
                        </Link>
                      ) : (
                        <span className="text-ink-soft">Next</span>
                      )}
                    </div>
                  ) : null}
                </div>
              </form>
            )}
          </Card>
          </div>
        </div>

        <Card title={usedQuantity.length === 1 ? "1 quantity used" : `${usedQuantity.length} quantities used`}>
          {usedQuantity.length === 0 ? (
            <Empty>No quantity has been used yet. Record it from a warehouse, or from a vehicle, with a reason or a place and no customer.</Empty>
          ) : (
            <ul className="grid gap-2">
              {usedQuantity.map((movement) => (
                <li key={movement.id} className="rounded-lg border border-line px-3 py-3 text-sm">
                  <p className="font-medium">
                    {movement.quantity} {movement.product.unit} · {movement.product.name}
                  </p>
                  <p className="mt-1 text-ink-soft">
                    {movement.job?.customer?.name ? movement.job.customer.name : "No customer"}
                    {" · "}
                    {movement.note || movement.job?.location || movement.job?.title || "No reason recorded"}
                  </p>
                  <p className="mt-1 text-ink-soft">
                    {formatWhen(movement.createdAt)} · {actorLabel(movement.actor, movement.actorName)}
                  </p>
                  {canCorrect ? (
                    <div className="mt-3 grid gap-3 border-t border-line pt-3">
                      <form action={correctUsedQuantityNoteAction} className="grid gap-3">
                        <KeepFilters filters={view} />
                        <input type="hidden" name="movementId" value={movement.id} />
                        <Field label="Note">
                          <input name="note" required defaultValue={movement.note} className={inputClass} placeholder="Where this was used" />
                        </Field>
                        <div>
                          <SubmitButton tone="ghost">Save note</SubmitButton>
                        </div>
                      </form>
                      <form action={restoreUsedQuantityAction} className="grid gap-3">
                        <KeepFilters filters={view} />
                        <input type="hidden" name="movementId" value={movement.id} />
                        <Field label="Wrong entry">
                          <input name="note" required className={inputClass} placeholder="What was actually used" />
                        </Field>
                        <div>
                          <SubmitButton tone="ghost">Put quantity back</SubmitButton>
                        </div>
                      </form>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function CorrectUsed({
  serialId,
  note,
  filters,
  warehouses,
  vehicles,
}: {
  serialId: string;
  note: string;
  filters: InstalledFilters;
  warehouses: { id: string; name: string }[];
  vehicles: { id: string; name: string; plate: string }[];
}) {
  return (
    <div className="mt-4 grid gap-4 border-t border-line pt-4">
      <form action={correctUsedNoteAction} className="grid gap-3">
        <h3 className="text-sm font-medium">Correct the note</h3>
        <KeepFilters filters={filters} />
        <input type="hidden" name="serialId" value={serialId} />
        <Field label="Where it was used">
          <input name="note" required defaultValue={note} className={inputClass} placeholder="Where this was used, or which unit was used" />
        </Field>
        <div>
          <SubmitButton tone="ghost">Save note</SubmitButton>
        </div>
      </form>
      {warehouses.length === 0 ? (
        <p className="text-sm text-ink-soft">Add a warehouse before you can bring this unit back.</p>
      ) : (
        <form action={returnInstalledAction} className="grid gap-3">
          <h3 className="text-sm font-medium">Wrong entry</h3>
          <p className="text-sm text-ink-soft">Bring this unit back if it was marked used or retired by mistake, and note which unit was used.</p>
          <KeepFilters filters={filters} />
          <input type="hidden" name="serialId" value={serialId} />
          <Field label="Warehouse">
            <ChoiceField
              name="warehouseId"
              label="Warehouse"
              defaultValue={warehouses[0]?.id ?? ""}
              options={warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))}
            />
          </Field>
          {vehicles.length > 0 ? (
            <Field label="Car, if retrieving">
              <ChoiceField
                name="vehicleId"
                label="Car, if retrieving"
                defaultValue={vehicles[0]?.id ?? ""}
                options={vehicles.map((vehicle) => ({ value: vehicle.id, label: `${vehicle.name} · ${vehicle.plate}` }))}
              />
            </Field>
          ) : null}
          <Field label="Note">
            <input name="note" required className={inputClass} placeholder="Which unit was used" />
          </Field>
          <div className="flex flex-wrap gap-2">
            <SubmitButton>Return to warehouse</SubmitButton>
            {vehicles.length > 0 ? (
              <SubmitButton formAction={retrieveAction} tone="ghost">
                Retrieve to car
              </SubmitButton>
            ) : null}
          </div>
        </form>
      )}
    </div>
  );
}

function KeepFilters({ filters }: { filters: InstalledFilters }) {
  return (
    <>
      <input type="hidden" name="returnTo" value="/installed" />
      {filters.q ? <input type="hidden" name="keep_q" value={filters.q} /> : null}
      {filters.product ? <input type="hidden" name="keep_product" value={filters.product} /> : null}
      {filters.site ? <input type="hidden" name="keep_site" value={filters.site} /> : null}
      {filters.page > 1 ? <input type="hidden" name="keep_page" value={String(filters.page)} /> : null}
      {filters.id ? <input type="hidden" name="keep_id" value={filters.id} /> : null}
    </>
  );
}

function readFilters(params: { q?: string; product?: string; site?: string; page?: string; id?: string }): InstalledFilters {
  const page = /^\d+$/.test(params.page ?? "") ? Number(params.page) : 1;
  const product = params.product ?? "";
  const id = params.id ?? "";
  return {
    q: (params.q ?? "").trim().slice(0, 80),
    product: /^[a-z0-9]+$/i.test(product) && product.length <= 40 ? product : "",
    site: (params.site ?? "").trim().slice(0, 80),
    page: page > 0 && page < 100000 ? page : 1,
    id: /^[a-z0-9]+$/i.test(id) && id.length <= 40 ? id : "",
  };
}

function installedWhere(organizationId: string, filters: InstalledFilters): Prisma.SerialUnitWhereInput {
  const where: Prisma.SerialUnitWhereInput = { organizationId, status: { in: ["INSTALLED", "RETIRED"] } };
  if (filters.product) where.productId = filters.product;
  if (filters.site) where.site = { name: filters.site };
  if (filters.q) {
    where.OR = [
      { serialNumber: { contains: filters.q } },
      { product: { name: { contains: filters.q } } },
      { product: { sku: { contains: filters.q } } },
      { site: { name: { contains: filters.q } } },
      { site: { customer: { name: { contains: filters.q } } } },
      { site: { customer: { accountNumber: { contains: filters.q } } } },
      { movements: { some: { note: { contains: filters.q } } } },
    ];
  }
  return where;
}

function installedHref(filters: InstalledFilters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.product) params.set("product", filters.product);
  if (filters.site) params.set("site", filters.site);
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.id) params.set("id", filters.id);
  const query = params.toString();
  return query ? `/installed?${query}` : "/installed";
}
