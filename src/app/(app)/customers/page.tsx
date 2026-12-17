import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { createSite, deleteCustomer, updateCustomer } from "@/actions/catalog";
import { AddCustomerButton } from "@/components/add-customer";
import { ChoiceField } from "@/components/choice-field";
import { CustomerSchedule } from "@/components/customer-schedule";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { mapsHref, placeLabel } from "@/lib/maps";
import { requireUser } from "@/lib/session";
import { settingValues } from "@/lib/settings";

const PAGE_SIZE = 25;

type SitesFilter = "all" | "with" | "without";

type CustomerFilters = {
  q: string;
  site: string;
  sites: SitesFilter;
  page: number;
  id: string;
  edit: boolean;
};

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; q?: string; site?: string; sites?: string; page?: string; id?: string; edit?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const organizationId = user.organizationId;
  const filters = readFilters(params);
  const where = customerWhere(organizationId, filters);
  const canWrite = user.role === "ADMIN" || user.role === "NOC" || user.role === "STOREKEEPER" || user.role === "TECHNICIAN";
  const canPlan = user.role === "ADMIN" || user.role === "NOC" || user.role === "STOREKEEPER";

  const [siteNames, total, selected, people] = await Promise.all([
    settingValues(organizationId, "SITE_NAME"),
    prisma.customer.count({ where }),
    filters.id
      ? prisma.customer.findFirst({
          where: { id: filters.id, organizationId },
          include: { sites: { orderBy: { name: "asc" } } },
        })
      : Promise.resolve(null),
    canPlan && filters.id
      ? prisma.user.findMany({
          where: { organizationId, deactivated: false },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const view: CustomerFilters = { ...filters, page, id: selected?.id ?? "" };
  const customers = await prisma.customer.findMany({
    where,
    orderBy: [{ accountNumber: "asc" }, { id: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    include: {
      sites: {
        take: 1,
        select: {
          _count: { select: { serials: { where: { status: "INSTALLED" } } } },
        },
      },
    },
  });
  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, total);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
          <p className="mt-1 text-sm text-ink-soft">Who equipment is dispatched to.</p>
        </div>
        {canWrite ? <AddCustomerButton query={view.q} siteNames={siteNames} /> : null}
      </div>
      <Flash error={params.error} ok={params.ok} />
      <div className="overflow-hidden rounded-lg border border-line">
        <form method="get" action="/customers" className="border-b border-line">
          <input
            name="q"
            defaultValue={view.q}
            placeholder="Search account number, name, or phone..."
            autoComplete="off"
            aria-label="Search customers"
            className="w-full bg-transparent px-4 py-3 text-sm text-ink outline-none placeholder:text-ink-soft"
          />
        </form>
        {customers.length === 0 ? (
          <p className="px-4 py-8 text-sm text-ink-soft">{view.q ? "No customers match this search." : "No customers yet."}</p>
        ) : (
          <>
          <ul className="md:hidden">
            {customers.map((customer) => {
              const open = customer.id === view.id;
              const installed = customer.sites[0]?._count.serials ?? 0;
              return (
                <li key={customer.id} className={`border-t border-line px-4 py-3 ${open ? "bg-pine/10" : ""}`}>
                  <Link href={customerHref({ ...view, id: customer.id, edit: false })} className="block text-ink" aria-current={open ? "page" : undefined}>
                    <span className="font-mono font-medium">{customer.accountNumber}</span>
                    <span className="mt-0.5 block text-sm">{customer.name}</span>
                    <span className="mt-0.5 block text-sm text-ink-soft">{customer.phone}</span>
                    <span className="mt-1 flex items-center justify-between gap-3 text-sm">
                      <span>{customer.location || "—"}</span>
                      <span className="text-ink-soft">{installed} installed</span>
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
                  <th className="px-4 py-3 font-medium">Account</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">Area</th>
                  <th className="px-4 py-3 font-medium">Installed</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => {
                  const open = customer.id === view.id;
                  const installed = customer.sites[0]?._count.serials ?? 0;
                  return (
                    <tr key={customer.id} className={`border-t border-line ${open ? "bg-pine/10" : ""}`}>
                      <td className="px-4 py-3">
                        <Link href={customerHref({ ...view, id: customer.id, edit: false })} className="font-mono font-medium text-ink" aria-current={open ? "page" : undefined}>
                          {customer.accountNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">{customer.name}</td>
                      <td className="whitespace-nowrap px-4 py-3">{customer.phone}</td>
                      <td className="px-4 py-3">{customer.location || "—"}</td>
                      <td className="px-4 py-3">{installed}</td>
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
              <Link href={customerHref({ ...view, page: page - 1 })} className="font-medium text-pine">
                Previous
              </Link>
            ) : (
              <span className="text-ink-soft">Previous</span>
            )}
            <span className="text-ink-soft">
              Page {page} of {pageCount}
            </span>
            {page < pageCount ? (
              <Link href={customerHref({ ...view, page: page + 1 })} className="font-medium text-pine">
                Next
              </Link>
            ) : (
              <span className="text-ink-soft">Next</span>
            )}
          </div>
        </div>
      ) : null}

      {selected ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4">
          <div role="dialog" aria-modal="true" aria-label={selected.accountNumber} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-mono text-lg font-semibold">{selected.accountNumber}</h2>
              <span className="flex shrink-0 items-center gap-3">
                {canWrite && !view.edit ? (
                  <Link href={customerHref({ ...view, edit: true })} className="text-sm font-medium text-pine">
                    Edit
                  </Link>
                ) : null}
                <Link href={customerHref({ ...view, id: "", edit: false })} className="text-sm font-medium text-pine">
                  Close
                </Link>
              </span>
            </div>
            {view.edit && canWrite ? (
              <form action={updateCustomer} className="mt-4 grid gap-3">
                <KeepFilters filters={view} />
                <input type="hidden" name="customerId" value={selected.id} />
                <Field label="Account number">
                  <input name="accountNumber" required autoFocus defaultValue={selected.accountNumber} className={inputClass} />
                </Field>
                <Field label="Name">
                  <input name="name" required defaultValue={selected.name} className={inputClass} />
                </Field>
                <Field label="Phone">
                  <input name="phone" required defaultValue={selected.phone} className={inputClass} />
                </Field>
                <Field label="Area">
                  <input name="location" defaultValue={selected.location} className={inputClass} placeholder="e.g. Syokimau" />
                </Field>
                <Field label="Pin or place">
                  <input name="pin" defaultValue={selected.pin} className={inputClass} placeholder="Maps link, coordinates, or Kitengela, Acacia Road" />
                </Field>
                <p className="text-xs text-ink-soft">Paste a Google Maps link or coordinates, or write a place Maps can find. Navigate uses this for the client.</p>
                <div className="flex justify-end gap-2">
                  <Link href={customerHref({ ...view, edit: false })} className="rounded-md border border-line bg-card px-3 py-2 text-sm text-ink">
                    Cancel
                  </Link>
                  <SubmitButton>Save</SubmitButton>
                </div>
              </form>
            ) : (
              <>
                <p className="mt-3 text-sm">{selected.name}</p>
                <p className="mt-1 text-sm">{selected.phone}</p>
                <p className="mt-1 text-sm text-ink-soft">{selected.location || "No area"}</p>
                {selected.pin ? (
                  <p className="mt-2 text-sm">
                    <span className="text-ink-soft">{placeLabel(selected.pin)} · </span>
                    {mapsHref(selected.pin) ? (
                      <a href={mapsHref(selected.pin)!} className="font-medium text-pine">
                        Open in Maps
                      </a>
                    ) : (
                      <span>{selected.pin}</span>
                    )}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-ink-soft">No pin yet. Edit to add a Maps link, coordinates, or a place Maps can find.</p>
                )}
              </>
            )}
            {!view.edit && selected.sites.length === 0 ? (
              <p className="mt-4 text-sm text-ink-soft">No site yet.</p>
            ) : null}
            {!view.edit && selected.sites.length > 0 ? (
              <p className="mt-4 text-sm">
                <span className="font-medium">{selected.sites[0].name}</span>
                {selected.sites[0].address ? <span className="text-ink-soft"> · {selected.sites[0].address}</span> : null}
              </p>
            ) : null}
            {canWrite && !view.edit && selected.sites.length === 0 ? (
              siteNames.length === 0 ? (
                <p className="mt-4 text-sm text-ink-soft">
                  {user.role === "ADMIN" ? (
                    <>
                      <Link href="/settings" className="font-medium text-pine">
                        Add site names in Settings
                      </Link>{" "}
                      before creating a site.
                    </>
                  ) : (
                    "Ask an admin to add site names before you can create a site."
                  )}
                </p>
              ) : (
                <form action={createSite} className="mt-4 grid gap-3">
                  <KeepFilters filters={view} />
                  <input type="hidden" name="customerId" value={selected.id} />
                  <Field label="Site name">
                    <ChoiceField
                      name="name"
                      label="Site name"
                      defaultValue={siteNames[0] ?? ""}
                      options={siteNames.map((name) => ({ value: name, label: name }))}
                    />
                  </Field>
                  <Field label="Address">
                    <input name="address" required className={inputClass} placeholder="Street, landmark, or a Maps pin" />
                  </Field>
                  <SubmitButton tone="ghost">Add site</SubmitButton>
                </form>
              )
            ) : null}
            {canPlan && !view.edit ? (
              <CustomerSchedule
                customerId={selected.id}
                keepQ={view.q}
                keepSite={view.site}
                keepSites={view.sites}
                keepPage={view.page}
                people={people}
                location={selected.pin || selected.location || selected.sites[0]?.address || selected.sites[0]?.name || ""}
                contactPhone={selected.phone}
              />
            ) : null}
            {user.role === "ADMIN" && !view.edit ? (
              <form action={deleteCustomer} className="mt-5 grid gap-3 border-t border-line pt-4">
                <input type="hidden" name="returnTo" value="/customers" />
                {view.q ? <input type="hidden" name="keep_q" value={view.q} /> : null}
                {view.site ? <input type="hidden" name="keep_site" value={view.site} /> : null}
                {view.sites !== "all" ? <input type="hidden" name="keep_sites" value={view.sites} /> : null}
                {view.page > 1 ? <input type="hidden" name="keep_page" value={String(view.page)} /> : null}
                <input type="hidden" name="customerId" value={selected.id} />
                <p className="text-sm text-ink-soft">This removes the account and its site. Jobs stay, without this client. Installed equipment has to be retrieved first.</p>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="confirm" value="yes" required className="size-4" />
                  Delete this client
                </label>
                <div className="flex justify-end">
                  <SubmitButton tone="danger">Delete</SubmitButton>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function KeepFilters({ filters }: { filters: CustomerFilters }) {
  return (
    <>
      <input type="hidden" name="returnTo" value="/customers" />
      {filters.q ? <input type="hidden" name="keep_q" value={filters.q} /> : null}
      {filters.site ? <input type="hidden" name="keep_site" value={filters.site} /> : null}
      {filters.sites !== "all" ? <input type="hidden" name="keep_sites" value={filters.sites} /> : null}
      {filters.page > 1 ? <input type="hidden" name="keep_page" value={String(filters.page)} /> : null}
      {filters.id ? <input type="hidden" name="keep_id" value={filters.id} /> : null}
    </>
  );
}

function readFilters(params: { q?: string; site?: string; sites?: string; page?: string; id?: string; edit?: string }): CustomerFilters {
  const page = /^\d+$/.test(params.page ?? "") ? Number(params.page) : 1;
  const id = params.id ?? "";
  const validId = /^[a-z0-9]+$/i.test(id) && id.length <= 40 ? id : "";
  return {
    q: (params.q ?? "").trim().slice(0, 80),
    site: (params.site ?? "").trim().slice(0, 80),
    sites: params.sites === "with" || params.sites === "without" ? params.sites : "all",
    page: page > 0 && page < 100000 ? page : 1,
    id: validId,
    edit: params.edit === "1" && Boolean(validId),
  };
}

function customerWhere(organizationId: string, filters: CustomerFilters): Prisma.CustomerWhereInput {
  const where: Prisma.CustomerWhereInput = { organizationId };
  if (filters.q) {
    where.OR = [
      { name: { contains: filters.q } },
      { accountNumber: { contains: filters.q } },
      { phone: { contains: filters.q } },
      { location: { contains: filters.q } },
      { sites: { some: { name: { contains: filters.q } } } },
      { sites: { some: { address: { contains: filters.q } } } },
    ];
  }
  if (filters.site) {
    where.sites = { some: { name: filters.site } };
  } else if (filters.sites === "with") {
    where.sites = { some: {} };
  } else if (filters.sites === "without") {
    where.sites = { none: {} };
  }
  return where;
}

function customerHref(filters: CustomerFilters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.site) params.set("site", filters.site);
  if (filters.sites !== "all") params.set("sites", filters.sites);
  if (filters.page > 1) params.set("page", String(filters.page));
  if (filters.id) params.set("id", filters.id);
  if (filters.edit && filters.id) params.set("edit", "1");
  const query = params.toString();
  return query ? `/customers?${query}` : "/customers";
}
