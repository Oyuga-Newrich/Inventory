import Link from "next/link";
import { loadWorkPrices } from "@/lib/price-list";
import type { Prisma } from "@prisma/client";
import { createHotspot, updateHotspot } from "@/actions/catalog";
import { HotspotActions } from "@/components/hotspot-actions";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { mapsHref, placeLabel } from "@/lib/maps";
import { formatWhen } from "@/lib/labels";
import { callHref } from "@/lib/phone";
import { requireUser } from "@/lib/session";

const PAGE_SIZE = 25;

type HotspotFilters = {
  q: string;
  page: number;
  id: string;
  edit: boolean;
  add: boolean;
};

export default async function HotspotsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; q?: string; page?: string; id?: string; edit?: string; add?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const organizationId = user.organizationId;
  const filters = readFilters(params);
  const isAdmin = user.role === "ADMIN";
  const canPlan = user.role === "ADMIN" || user.role === "NOC" || user.role === "STOREKEEPER";
  const canAdd = canPlan;
  const prices = canPlan ? await loadWorkPrices(user.organizationId) : [];
  const canRetrieve = user.role !== "NOC";
  const viewFlags: HotspotFilters = { ...filters, add: filters.add && canAdd };
  const where = hotspotWhere(organizationId, viewFlags);

  const [total, selected, vehicles, people] = await Promise.all([
    prisma.hotspot.count({ where }),
    viewFlags.id
      ? prisma.hotspot.findFirst({
          where: { id: viewFlags.id, organizationId },
          include: {
            serials: {
              where: { status: "HOTSPOT" },
              include: { product: true },
              orderBy: { serialNumber: "asc" },
            },
          },
        })
      : Promise.resolve(null),
    canRetrieve ? prisma.vehicle.findMany({ where: { organizationId }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    canPlan && viewFlags.id
      ? prisma.user.findMany({
          where: { organizationId, deactivated: false },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(viewFlags.page, pageCount);
  const view: HotspotFilters = { ...viewFlags, page, id: selected?.id ?? "" };
  const hotspots = await prisma.hotspot.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: { _count: { select: { serials: { where: { status: "HOTSPOT" } } } } },
  });
  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, total);
  const myVehicle = user.role === "TECHNICIAN" ? vehicles.find((vehicle) => vehicle.id === user.activeVehicleId) : null;

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Hotspots</h1>
          <p className="mt-1 text-sm text-ink-soft">Places with equipment and no customer account.</p>
        </div>
        {canAdd ? (
          <Link href={hotspotHref({ ...view, add: true, edit: false })} className="shrink-0 rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white">
            + Add hotspot
          </Link>
        ) : null}
      </div>
      <Flash error={params.error} ok={params.ok} />
      <div className="overflow-hidden rounded-lg border border-line">
        <form method="get" action="/hotspots" className="border-b border-line">
          <input
            name="q"
            defaultValue={view.q}
            placeholder="Search name, place, host, or serial..."
            autoComplete="off"
            aria-label="Search hotspots"
            className="w-full bg-transparent px-4 py-3 text-sm text-ink outline-none placeholder:text-ink-soft"
          />
        </form>
        {hotspots.length === 0 ? (
          <p className="px-4 py-8 text-sm text-ink-soft">{view.q ? "No hotspots match this search." : "No hotspots yet."}</p>
        ) : (
          <>
            <ul className="md:hidden">
              {hotspots.map((hotspot) => {
                const open = hotspot.id === view.id;
                return (
                  <li key={hotspot.id} className={`border-t border-line px-4 py-3 ${open ? "bg-pine/10" : ""}`}>
                    <Link href={hotspotHref({ ...view, id: hotspot.id, edit: false, add: false })} className="block text-ink" aria-current={open ? "page" : undefined}>
                      <span className="font-medium">
                        {hotspot.name}
                        {hotspot.stolenAt ? <span className="ml-2 text-xs font-medium text-danger">Stolen</span> : null}
                      </span>
                      <span className="mt-0.5 block text-sm">{hotspot.hostName || "No host"}</span>
                      <span className="mt-0.5 block text-sm text-ink-soft">{hotspot.hostPhone || "No phone"}</span>
                      <span className="mt-1 flex items-center justify-between gap-3 text-sm">
                        <span>{placeLabel(hotspot.address) || "—"}</span>
                        <span className="text-ink-soft">{hotspot._count.serials} installed</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-ink-soft">
                  <tr>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Host</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Place</th>
                    <th className="px-4 py-3 font-medium">Installed</th>
                  </tr>
                </thead>
                <tbody>
                  {hotspots.map((hotspot) => {
                    const open = hotspot.id === view.id;
                    return (
                      <tr key={hotspot.id} className={`border-t border-line ${open ? "bg-pine/10" : ""}`}>
                        <td className="px-4 py-3">
                          <Link href={hotspotHref({ ...view, id: hotspot.id, edit: false, add: false })} className="font-medium text-ink" aria-current={open ? "page" : undefined}>
                            {hotspot.name}
                            {hotspot.stolenAt ? <span className="ml-2 text-xs font-medium text-danger">Stolen</span> : null}
                          </Link>
                        </td>
                        <td className="px-4 py-3">{hotspot.hostName || "—"}</td>
                        <td className="whitespace-nowrap px-4 py-3">{hotspot.hostPhone || "—"}</td>
                        <td className="px-4 py-3">{placeLabel(hotspot.address) || "—"}</td>
                        <td className="px-4 py-3">{hotspot._count.serials}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      {pageCount > 1 ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-ink-soft">
            Showing {start}–{end} of {total}
          </p>
          <div className="flex items-center gap-3">
            {page > 1 ? (
              <Link href={hotspotHref({ ...view, page: page - 1 })} className="font-medium text-pine">
                Previous
              </Link>
            ) : (
              <span className="text-ink-soft">Previous</span>
            )}
            <span className="text-ink-soft">
              Page {page} of {pageCount}
            </span>
            {page < pageCount ? (
              <Link href={hotspotHref({ ...view, page: page + 1 })} className="font-medium text-pine">
                Next
              </Link>
            ) : (
              <span className="text-ink-soft">Next</span>
            )}
          </div>
        </div>
      ) : null}

      {view.add ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4">
          <div role="dialog" aria-modal="true" aria-label="Add hotspot" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl">
            <h2 className="text-lg font-semibold">Add hotspot</h2>
            <form action={createHotspot} className="mt-4 grid gap-3">
              <KeepFilters filters={{ ...view, add: false }} />
              <Field label="Name">
                <input name="name" required autoFocus className={inputClass} placeholder="Market tower" />
              </Field>
              <Field label="Place">
                <input name="address" className={inputClass} placeholder="Maps link, coordinates, or a place Maps can find" />
              </Field>
              <Field label="Host name">
                <input name="hostName" className={inputClass} placeholder="Person on site" />
              </Field>
              <Field label="Host phone">
                <input name="hostPhone" className={inputClass} placeholder="0712 000 000" />
              </Field>
              <div className="flex justify-end gap-2">
                <Link href={hotspotHref({ ...view, add: false })} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
                  Cancel
                </Link>
                <SubmitButton>Add hotspot</SubmitButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {selected && !view.add ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4">
          <div role="dialog" aria-modal="true" aria-label={selected.name} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold">{selected.name}</h2>
              <span className="flex shrink-0 items-center gap-3">
                {isAdmin && !view.edit ? (
                  <Link href={hotspotHref({ ...view, edit: true })} className="text-sm font-medium text-pine">
                    Edit
                  </Link>
                ) : null}
                <Link href={hotspotHref({ ...view, id: "", edit: false })} className="text-sm font-medium text-pine">
                  Close
                </Link>
              </span>
            </div>
            {view.edit && isAdmin ? (
              <form action={updateHotspot} className="mt-4 grid gap-3">
                <KeepFilters filters={{ ...view, edit: false }} />
                <input type="hidden" name="hotspotId" value={selected.id} />
                <Field label="Name">
                  <input name="name" required autoFocus defaultValue={selected.name} className={inputClass} />
                </Field>
                <Field label="Place">
                  <input name="address" defaultValue={selected.address} className={inputClass} placeholder="Maps link, coordinates, or a place Maps can find" />
                </Field>
                <Field label="Host name">
                  <input name="hostName" defaultValue={selected.hostName} className={inputClass} />
                </Field>
                <Field label="Host phone">
                  <input name="hostPhone" defaultValue={selected.hostPhone} className={inputClass} />
                </Field>
                <div className="flex justify-end gap-2">
                  <Link href={hotspotHref({ ...view, edit: false })} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
                    Cancel
                  </Link>
                  <SubmitButton>Save</SubmitButton>
                </div>
              </form>
            ) : (
              <>
                {selected.stolenAt ? <p className="mt-3 text-sm font-medium text-danger">Stolen {formatWhen(selected.stolenAt)}</p> : null}
                <p className="mt-3 text-sm">{selected.hostName || "No host"}</p>
                {selected.hostPhone ? (
                  callHref(selected.hostPhone) ? (
                    <p className="mt-1 text-sm">
                      <a href={callHref(selected.hostPhone)!} className="font-medium text-pine">
                        {selected.hostPhone}
                      </a>
                    </p>
                  ) : (
                    <p className="mt-1 text-sm">{selected.hostPhone}</p>
                  )
                ) : (
                  <p className="mt-1 text-sm text-ink-soft">No phone</p>
                )}
                <p className="mt-1 text-sm text-ink-soft">{placeLabel(selected.address) || "No place"}</p>
                {selected.address && mapsHref(selected.address) ? (
                  <p className="mt-2 text-sm">
                    <a href={mapsHref(selected.address)!} className="font-medium text-pine">
                      Open in Maps
                    </a>
                  </p>
                ) : null}
                <div className="mt-4">
                  <p className="text-sm font-medium">Installed</p>
                  {selected.stolenAt ? (
                    <p className="mt-1 text-sm text-ink-soft">Equipment that was here has been written off.</p>
                  ) : selected.serials.length === 0 ? (
                    <p className="mt-1 text-sm text-ink-soft">Nothing is installed here.</p>
                  ) : (
                    <ul className="mt-2 grid gap-1 text-sm">
                      {selected.serials.map((serial) => (
                        <li key={serial.id}>
                          <span className="font-mono text-xs">{serial.serialNumber}</span> {serial.product.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <HotspotActions
                  prices={prices}
                  hotspotId={selected.id}
                  keepQ={view.q}
                  keepPage={view.page}
                  serials={selected.serials.map((serial) => ({ id: serial.id, serialNumber: serial.serialNumber, productName: serial.product.name }))}
                  vehicles={vehicles.map((vehicle) => ({ id: vehicle.id, name: vehicle.name, plate: vehicle.plate }))}
                  technicianVehicle={myVehicle ? { id: myVehicle.id, name: myVehicle.name, plate: myVehicle.plate } : null}
                  pickVehicle={user.role !== "TECHNICIAN"}
                  canRetrieve={canRetrieve && !selected.stolenAt}
                  canSchedule={canPlan}
                  canMarkStolen={!selected.stolenAt}
                  people={people}
                  location={selected.address || selected.name}
                  contactPhone={selected.hostPhone}
                />
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function KeepFilters({ filters }: { filters: HotspotFilters }) {
  return (
    <>
      <input type="hidden" name="returnTo" value="/hotspots" />
      {filters.q ? <input type="hidden" name="keep_q" value={filters.q} /> : null}
      {filters.page > 1 ? <input type="hidden" name="keep_page" value={String(filters.page)} /> : null}
      {filters.id ? <input type="hidden" name="keep_id" value={filters.id} /> : null}
    </>
  );
}

function readFilters(params: { q?: string; page?: string; id?: string; edit?: string; add?: string }): HotspotFilters {
  const page = /^\d+$/.test(params.page ?? "") ? Number(params.page) : 1;
  const id = params.id ?? "";
  const validId = /^[a-z0-9]+$/i.test(id) && id.length <= 40 ? id : "";
  return {
    q: (params.q ?? "").trim().slice(0, 80),
    page: page > 0 && page < 100000 ? page : 1,
    id: validId,
    edit: params.edit === "1" && Boolean(validId),
    add: params.add === "1",
  };
}

function hotspotWhere(organizationId: string, filters: HotspotFilters): Prisma.HotspotWhereInput {
  const where: Prisma.HotspotWhereInput = { organizationId };
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q } },
      { address: { contains: filters.q } },
      { hostName: { contains: filters.q } },
      { hostPhone: { contains: filters.q } },
      { serials: { some: { serialNumber: { contains: filters.q } } } },
    ];
  }
  return where;
}

function hotspotHref(filters: HotspotFilters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.id) params.set("id", filters.id);
  if (filters.edit && filters.id) params.set("edit", "1");
  if (filters.add) params.set("add", "1");
  const query = params.toString();
  return query ? `/hotspots?${query}` : "/hotspots";
}
