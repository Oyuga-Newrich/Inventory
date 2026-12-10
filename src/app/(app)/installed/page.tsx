import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { retireAction, retrieveAction, returnInstalledAction, upgradeAction } from "@/actions/stock";
import { SelectPage } from "@/components/select-page";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Field, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { productLabel } from "@/lib/labels";
import { requireUser } from "@/lib/session";

const PAGE_SIZE = 25;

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
  searchParams: Promise<{ error?: string; ok?: string; q?: string; product?: string; site?: string; page?: string; id?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const organizationId = user.organizationId;
  const filters = readFilters(params);
  const where = installedWhere(organizationId, filters);
  const canRetire = user.role === "ADMIN" || user.role === "STOREKEEPER";
  const isTechnician = user.role === "TECHNICIAN";

  const [products, sites, warehouses, vehicles, replacements, total, selected] = await Promise.all([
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
    filters.id
      ? prisma.serialUnit.findFirst({
          where: { id: filters.id, organizationId, status: "INSTALLED" },
          include: { product: true, site: { include: { customer: true } } },
        })
      : Promise.resolve(null),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const view: InstalledFilters = { ...filters, page, id: selected?.id ?? "" };
  const units = await prisma.serialUnit.findMany({
    where,
    orderBy: [{ serialNumber: "asc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: { product: true, site: { include: { customer: true } } },
  });

  const filtering = Boolean(view.q || view.product || view.site);
  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, total);

  return (
    <div>
      <PageHeader
        title="Installed units"
        description="Search by serial, product, customer, or site. Retrieve a unit onto a car, upgrade the site with a replacement, or send it back to a warehouse."
      />
      <Flash error={params.error} ok={params.ok} />
      <div className="grid gap-6">
        <Card title="Find a unit">
          <form method="get" action="/installed" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <Field label="Search">
              <input
                name="q"
                defaultValue={view.q}
                className={inputClass}
                placeholder="Serial, product, customer, or site"
                autoComplete="off"
              />
            </Field>
            <Field label="Product">
              <select name="product" defaultValue={view.product} className={inputClass}>
                <option value="">Any product</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {productLabel(product)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Site">
              <select name="site" defaultValue={view.site} className={inputClass}>
                <option value="">Any site</option>
                {sites.map((site) => (
                  <option key={site.name} value={site.name}>
                    {site.name}
                  </option>
                ))}
              </select>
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
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-line bg-white px-4 py-2.5 text-base font-medium text-ink md:min-h-0 md:py-2 md:text-sm"
                >
                  Clear
                </Link>
              ) : null}
            </div>
          </form>
        </Card>

        <div className={selected ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)]" : "grid gap-6"}>
          {selected ? (
            <div className="lg:order-2 lg:sticky lg:top-6">
              <Card
                title={selected.serialNumber}
                action={
                  <Link href={installedHref({ ...view, id: "" })} className="text-sm font-medium text-pine">
                    Close
                  </Link>
                }
              >
                <p className="text-sm">{selected.product.name}</p>
                <p className="mt-1 text-sm text-ink-soft">
                  {selected.site?.customer.name ?? "No customer"} — {selected.site?.name ?? "No site"}
                </p>
                <form action={upgradeAction} className="mt-4 grid gap-3 border-t border-line pt-4">
                  <h3 className="text-sm font-medium">Upgrade this site</h3>
                  <KeepFilters filters={view} />
                  <input type="hidden" name="serialId" value={selected.id} />
                  {replacements.length === 0 ? (
                    <p className="text-sm text-ink-soft">Put the replacement on a car before upgrading this site.</p>
                  ) : (
                    <>
                      <Field label="Replacement from the car">
                        <select name="replacementId" required className={inputClass} defaultValue={replacements[0]?.id}>
                          {replacements.map((unit) => (
                            <option key={unit.id} value={unit.id}>
                              {unit.serialNumber} · {unit.product.name}
                              {isTechnician || !unit.vehicle ? "" : ` · ${unit.vehicle.name}`}
                            </option>
                          ))}
                        </select>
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
              </Card>
            </div>
          ) : null}

          <Card title={total === 1 ? "1 installed unit" : `${total} installed units`}>
            {units.length === 0 ? (
              <Empty>
                {filtering ? "No installed units match these filters." : "No equipment is installed at a customer site."}
              </Empty>
            ) : (
              <form action={isTechnician ? retrieveAction : returnInstalledAction} className="grid gap-4">
                <KeepFilters filters={{ ...view, id: "" }} />
                {isTechnician ? (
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
                        <select name="warehouseId" className={inputClass} defaultValue={warehouses[0]?.id}>
                          {warehouses.map((warehouse) => (
                            <option key={warehouse.id} value={warehouse.id}>
                              {warehouse.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                      {vehicles.length > 0 ? (
                        <Field label="Car, if retrieving">
                          <select name="vehicleId" className={inputClass} defaultValue={vehicles[0]?.id}>
                            {vehicles.map((vehicle) => (
                              <option key={vehicle.id} value={vehicle.id}>
                                {vehicle.name} · {vehicle.plate}
                              </option>
                            ))}
                          </select>
                        </Field>
                      ) : null}
                    </div>
                    <Field label="Note">
                      <input name="note" className={inputClass} />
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
                <SelectPage />
                <div className="hidden gap-3 px-3 text-xs font-medium uppercase tracking-wide text-ink-soft md:grid md:grid-cols-[auto_minmax(8rem,1fr)_minmax(8rem,1.2fr)_minmax(8rem,1fr)_minmax(6rem,0.8fr)_auto]">
                  <span />
                  <span>Serial</span>
                  <span>Product</span>
                  <span>Customer</span>
                  <span>Site</span>
                  <span />
                </div>
                <ul className="grid gap-2">
                  {units.map((unit) => {
                    const open = unit.id === view.id;
                    return (
                      <li
                        key={unit.id}
                        className={`rounded-lg border px-3 py-3 text-sm md:grid md:grid-cols-[auto_minmax(8rem,1fr)_minmax(8rem,1.2fr)_minmax(8rem,1fr)_minmax(6rem,0.8fr)_auto] md:items-center md:gap-3 ${
                          open ? "border-pine bg-[#eef3fb]" : "border-line"
                        }`}
                      >
                        <div className="flex items-start gap-3 md:contents">
                          <input type="checkbox" name="serialId" value={unit.id} aria-label={unit.serialNumber} className="mt-0.5 size-4 md:mt-0" />
                          <div className="min-w-0 md:contents">
                            <p className="font-mono text-xs md:text-sm">{unit.serialNumber}</p>
                            <p className="mt-1 md:mt-0">{unit.product.name}</p>
                            <p className="mt-1 text-ink-soft md:hidden">
                              {unit.site?.customer.name ?? "No customer"} — {unit.site?.name ?? "No site"}
                            </p>
                            <p className="hidden text-ink-soft md:block">{unit.site?.customer.name ?? "—"}</p>
                            <p className="hidden text-ink-soft md:block">{unit.site?.name ?? "—"}</p>
                          </div>
                        </div>
                        <Link href={installedHref({ ...view, id: unit.id })} className="mt-2 inline-block font-medium text-pine md:mt-0 md:text-right">
                          Upgrade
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
  const where: Prisma.SerialUnitWhereInput = { organizationId, status: "INSTALLED" };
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
