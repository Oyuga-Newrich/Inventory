import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { createCustomer, createSite } from "@/actions/catalog";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Field, Flash, PageHeader, inputClass } from "@/components/ui";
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

  const [siteNames, usedSites, total, selected] = await Promise.all([
    settingValues(organizationId, "SITE_NAME"),
    prisma.site.findMany({
      where: { organizationId },
      distinct: ["name"],
      select: { name: true },
      orderBy: { name: "asc" },
    }),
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
      _count: { select: { sites: true } },
      sites: { take: 1, select: { name: true } },
    },
  });

  const siteOptions = [...new Set([...siteNames, ...usedSites.map((site) => site.name)])].sort((a, b) =>
    a.localeCompare(b),
  );
  const filtering = Boolean(view.q || view.site || view.sites !== "all");
  const start = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(page * PAGE_SIZE, total);

  return (
    <div>
      <PageHeader
        title="Customers"
        description={
          user.role === "TECHNICIAN"
            ? "Search by name, account, phone, or address. Account number is required when you add someone."
            : "Search by name, account, phone, or address, then open a customer to see their site."
        }
      />
      <Flash error={params.error} ok={params.ok} />
      <div className="grid gap-6">
        {canWrite ? (
          <Card title="Add customer">
            <form action={createCustomer} className="grid gap-3 md:grid-cols-4 md:items-end">
              <KeepFilters filters={view} />
              <Field label="Name">
                <input name="name" required className={inputClass} />
              </Field>
              <Field label="Account number">
                <input
                  name="accountNumber"
                  required={user.role === "TECHNICIAN"}
                  className={inputClass}
                  placeholder={user.role === "TECHNICIAN" ? "Billing account number" : "Optional if they are not in billing yet"}
                />
              </Field>
              <Field label="Phone">
                <input name="phone" className={inputClass} />
              </Field>
              <SubmitButton>Add customer</SubmitButton>
            </form>
          </Card>
        ) : null}

        <Card title="Find a customer">
          <form method="get" action="/customers" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <Field label="Search">
              <input
                name="q"
                defaultValue={view.q}
                className={inputClass}
                placeholder="Name, account, phone, or address"
                autoComplete="off"
              />
            </Field>
            <Field label="Site name">
              <select name="site" defaultValue={view.site} className={inputClass}>
                <option value="">Any site</option>
                {siteOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sites">
              <select name="sites" defaultValue={view.sites} className={inputClass}>
                <option value="all">All customers</option>
                <option value="with">Has a site</option>
                <option value="without">No site yet</option>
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
                  href="/customers"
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
                title={selected.name}
                action={
                  <Link href={customerHref({ ...view, id: "" })} className="text-sm font-medium text-pine">
                    Close
                  </Link>
                }
              >
                <p className="font-mono text-xs text-ink-soft">{selected.accountNumber}</p>
                <p className="mt-1 text-sm text-ink-soft">{selected.phone || "No phone"}</p>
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
              </Card>
            </div>
          ) : null}

          <Card title={total === 1 ? "1 customer" : `${total} customers`}>
            {customers.length === 0 ? (
              <Empty>{filtering ? "No customers match these filters." : "No customers yet."}</Empty>
            ) : (
              <>
                <ul className="grid gap-2 md:hidden">
                  {customers.map((customer) => (
                    <li key={customer.id}>
                      <CustomerLink customer={customer} filters={view} />
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[36rem] text-left text-sm">
                    <thead className="text-xs uppercase tracking-wide text-ink-soft">
                      <tr>
                        <th className="whitespace-nowrap px-3 py-2 font-medium">Name</th>
                        <th className="whitespace-nowrap px-3 py-2 font-medium">Account</th>
                        <th className="whitespace-nowrap px-3 py-2 font-medium">Phone</th>
                        <th className="whitespace-nowrap px-3 py-2 font-medium">Site</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customers.map((customer) => {
                        const open = customer.id === view.id;
                        return (
                          <tr key={customer.id} className={`border-t border-line ${open ? "bg-[#eef3fb]" : ""}`}>
                            <td className="px-3 py-3">
                              <Link
                                href={customerHref({ ...view, id: customer.id })}
                                className="font-medium text-pine"
                                aria-current={open ? "page" : undefined}
                              >
                                {customer.name}
                              </Link>
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{customer.accountNumber}</td>
                            <td className="whitespace-nowrap px-3 py-3">{customer.phone || "—"}</td>
                            <td className="px-3 py-3 text-ink-soft">{siteSummary(customer)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {total > 0 ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <p className="text-ink-soft">
                      Showing {start}–{end} of {total}
                    </p>
                    {pageCount > 1 ? (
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
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function CustomerLink({
  customer,
  filters,
}: {
  customer: {
    id: string;
    name: string;
    accountNumber: string;
    phone: string;
    _count: { sites: number };
    sites: { name: string }[];
  };
  filters: CustomerFilters;
}) {
  const open = customer.id === filters.id;
  return (
    <Link
      href={customerHref({ ...filters, id: customer.id })}
      aria-current={open ? "page" : undefined}
      className={`block rounded-lg border px-3 py-3 ${open ? "border-pine bg-[#eef3fb]" : "border-line"}`}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block font-medium">{customer.name}</span>
          <span className="mt-0.5 block font-mono text-xs text-ink-soft">{customer.accountNumber}</span>
        </span>
        <span className="shrink-0 text-sm font-medium text-pine">Open</span>
      </span>
      <span className="mt-2 block text-sm text-ink-soft">
        {customer.phone || "No phone"} · {siteSummary(customer)}
      </span>
    </Link>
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

function siteSummary(customer: { _count: { sites: number }; sites: { name: string }[] }) {
  if (customer._count.sites === 0) return "No site";
  return customer.sites[0]?.name ?? "No site";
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
