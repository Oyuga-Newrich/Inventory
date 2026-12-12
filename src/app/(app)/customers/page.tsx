import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { createSite } from "@/actions/catalog";
import { AddCustomerButton } from "@/components/add-customer";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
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
};

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; q?: string; site?: string; sites?: string; page?: string; id?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const organizationId = user.organizationId;
  const filters = readFilters(params);
  const where = customerWhere(organizationId, filters);
  const canWrite = user.role === "ADMIN" || user.role === "STOREKEEPER" || user.role === "TECHNICIAN";

  const [siteNames, total, selected] = await Promise.all([
    settingValues(organizationId, "SITE_NAME"),
    prisma.customer.count({ where }),
    filters.id
      ? prisma.customer.findFirst({
          where: { id: filters.id, organizationId },
          include: { sites: { orderBy: { name: "asc" } } },
        })
      : Promise.resolve(null),
  ]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const view: CustomerFilters = { ...filters, page, id: selected?.id ?? "" };
  const customers = await prisma.customer.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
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
          <p className="mt-1 text-sm text-ink-soft">Who equipment is issued to.</p>
        </div>
        {canWrite ? <AddCustomerButton query={view.q} /> : null}
      </div>
      <Flash error={params.error} ok={params.ok} />
      <div className="overflow-hidden rounded-lg border border-line">
        <form method="get" action="/customers" className="border-b border-line">
          <input
            name="q"
            defaultValue={view.q}
            placeholder="Search customers..."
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
                  <Link href={customerHref({ ...view, id: customer.id })} className="block text-ink" aria-current={open ? "page" : undefined}>
                    <span className="font-medium">{customer.name}</span>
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
                        <Link href={customerHref({ ...view, id: customer.id })} className="font-medium text-ink" aria-current={open ? "page" : undefined}>
                          {customer.name}
                        </Link>
                      </td>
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
          <div role="dialog" aria-modal="true" aria-label={selected.name} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold">{selected.name}</h2>
              <Link href={customerHref({ ...view, id: "" })} className="text-sm font-medium text-pine">
                Close
              </Link>
            </div>
            <p className="mt-3 font-mono text-xs text-ink-soft">{selected.accountNumber}</p>
            <p className="mt-1 text-sm">{selected.phone}</p>
            <p className="mt-1 text-sm text-ink-soft">{selected.location || "No area"}</p>
            {selected.sites.length === 0 ? (
              <p className="mt-4 text-sm text-ink-soft">No site yet.</p>
            ) : (
              <p className="mt-4 text-sm">
                <span className="font-medium">{selected.sites[0].name}</span>
                <span className="text-ink-soft"> · {selected.sites[0].address}</span>
              </p>
            )}
            {canWrite && selected.sites.length === 0 ? (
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
                    <select name="name" required className={inputClass} defaultValue={siteNames[0]}>
                      {siteNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Address">
                    <input name="address" required className={inputClass} />
                  </Field>
                  <SubmitButton tone="ghost">Add site</SubmitButton>
                </form>
              )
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

function readFilters(params: { q?: string; site?: string; sites?: string; page?: string; id?: string }): CustomerFilters {
  const page = /^\d+$/.test(params.page ?? "") ? Number(params.page) : 1;
  const id = params.id ?? "";
  return {
    q: (params.q ?? "").trim().slice(0, 80),
    site: (params.site ?? "").trim().slice(0, 80),
    sites: params.sites === "with" || params.sites === "without" ? params.sites : "all",
    page: page > 0 && page < 100000 ? page : 1,
    id: /^[a-z0-9]+$/i.test(id) && id.length <= 40 ? id : "",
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
  const query = params.toString();
  return query ? `/customers?${query}` : "/customers";
}
