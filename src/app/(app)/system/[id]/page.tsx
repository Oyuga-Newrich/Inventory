import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { SerialStatus } from "@prisma/client";
import { addCompanyUser, deleteCompany, deleteCompanyUser, setCompanySuspended, updateCompany, updateCompanyUser } from "@/actions/system";
import { SubmitButton } from "@/components/submit-button";
import { Field, Flash, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { ROLE_LABEL, STATUS_LABEL } from "@/lib/labels";
import { PLAN_LABEL, PLANS, isPlan, planLabel } from "@/lib/plans";
import { requireRole } from "@/lib/session";

export default async function CompanyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["SYSTEM"]);
  const { id } = await params;
  const query = await searchParams;
  if (id === user.organizationId) redirect("/system");

  const company = await prisma.organization.findUnique({
    where: { id },
    include: {
      users: { orderBy: [{ role: "asc" }, { name: "asc" }] },
      _count: {
        select: { products: true, warehouses: true, vehicles: true, customers: true, jobs: true },
      },
    },
  });
  if (!company) notFound();

  const [openJobs, serials] = await Promise.all([
    prisma.job.count({
      where: { organizationId: company.id, status: { in: ["SCHEDULED", "ON_SITE"] } },
    }),
    prisma.serialUnit.groupBy({
      by: ["status"],
      where: { organizationId: company.id },
      _count: { _all: true },
    }),
  ]);

  const back = `/system/${company.id}`;
  const serialCount = (status: SerialStatus) => serials.find((row) => row.status === status)?._count._all ?? 0;
  const opened = company.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="grid gap-6">
      <div>
        <Link href="/system" className="text-sm text-pine">
          Companies
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{company.name}</h1>
            <p className="mt-1 text-sm text-ink-soft">
              {planLabel(company.plan)} · opened {opened}
            </p>
          </div>
          <Status suspended={company.suspended} />
        </div>
      </div>
      <Flash error={query.error} ok={query.ok} />

      <section className="rounded-xl border border-line bg-card p-4 sm:p-5">
        <h2 className="text-base font-semibold">Plan and name</h2>
        <form action={updateCompany} className="mt-4 grid gap-3 md:grid-cols-2">
          <input type="hidden" name="returnTo" value={back} />
          <input type="hidden" name="organizationId" value={company.id} />
          <Field label="Company name">
            <input name="name" required defaultValue={company.name} className={inputClass} />
          </Field>
          <Field label="Plan">
            <select name="plan" defaultValue={isPlan(company.plan) ? company.plan : "trial"} className={inputClass}>
              {PLANS.map((plan) => (
                <option key={plan} value={plan}>
                  {PLAN_LABEL[plan]}
                </option>
              ))}
            </select>
          </Field>
          <div className="md:col-span-2">
            <SubmitButton>Save company</SubmitButton>
          </div>
        </form>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <SuspendForm id={company.id} suspended={company.suspended} returnTo={back} />
          {company.suspended ? (
            <form action={deleteCompany} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="organizationId" value={company.id} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="confirm" value="yes" required className="size-4" />
                Delete this company
              </label>
              <SubmitButton tone="danger">Delete</SubmitButton>
            </form>
          ) : (
            <p className="text-sm text-ink-soft">Suspend this company before it can be deleted.</p>
          )}
        </div>
        <p className="mt-3 text-sm text-ink-soft">
          The company sees this plan on its own Company page.
          {company.suspended ? " Deleting removes its people, stock, customers, and jobs." : ""}
        </p>
      </section>

      <section className="rounded-xl border border-line bg-card p-4 sm:p-5">
        <h2 className="text-base font-semibold">In use</h2>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          <Stat label="People" value={company.users.length} />
          <Stat label="Products" value={company._count.products} />
          <Stat label="Warehouses" value={company._count.warehouses} />
          <Stat label="Vehicles" value={company._count.vehicles} />
          <Stat label="Customers" value={company._count.customers} />
          <Stat label="Open jobs" value={openJobs} />
          <Stat label="All jobs" value={company._count.jobs} />
          <Stat label={STATUS_LABEL.IN_STOCK} value={serialCount("IN_STOCK")} />
          <Stat label={STATUS_LABEL.ON_VEHICLE} value={serialCount("ON_VEHICLE")} />
          <Stat label={STATUS_LABEL.INSTALLED} value={serialCount("INSTALLED")} />
          <Stat label={STATUS_LABEL.HOTSPOT} value={serialCount("HOTSPOT")} />
          <Stat label={STATUS_LABEL.RETIRED} value={serialCount("RETIRED")} />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-card p-4 sm:p-5">
        <h2 className="text-base font-semibold">People</h2>
        <form action={addCompanyUser} className="mt-4 grid gap-3 border-b border-line pb-4 md:grid-cols-2">
          <input type="hidden" name="returnTo" value={back} />
          <input type="hidden" name="organizationId" value={company.id} />
          <Field label="Name">
            <input name="name" required className={inputClass} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" required className={inputClass} />
          </Field>
          <Field label="Password">
            <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
          </Field>
          <Field label="Role">
            <RoleSelect defaultValue="TECHNICIAN" />
          </Field>
          <div className="md:col-span-2">
            <SubmitButton>Add person</SubmitButton>
          </div>
        </form>
        <ul className="mt-4 grid gap-4">
          {company.users.map((member) => (
            <li key={member.id} className="border-t border-line pt-4">
              <form action={updateCompanyUser} className="grid gap-3 md:grid-cols-2">
                <input type="hidden" name="returnTo" value={back} />
                <input type="hidden" name="organizationId" value={company.id} />
                <input type="hidden" name="userId" value={member.id} />
                <Field label="Name">
                  <input name="name" required defaultValue={member.name} className={inputClass} />
                </Field>
                <Field label="Email">
                  <input name="email" type="email" required defaultValue={member.email} className={inputClass} />
                </Field>
                <Field label="Role">
                  <RoleSelect defaultValue={member.role === "SYSTEM" ? "ADMIN" : member.role} />
                </Field>
                <Field label="New password">
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Leave blank to keep the current password"
                    className={inputClass}
                  />
                </Field>
                <div>
                  <SubmitButton tone="ghost">Save person</SubmitButton>
                </div>
              </form>
              <form action={deleteCompanyUser} className="mt-3 flex flex-wrap items-center gap-2">
                <input type="hidden" name="returnTo" value={back} />
                <input type="hidden" name="organizationId" value={company.id} />
                <input type="hidden" name="userId" value={member.id} />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="confirm" value="yes" required className="size-4" />
                  Delete this account
                </label>
                <SubmitButton tone="danger">Delete</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function RoleSelect({ defaultValue }: { defaultValue: "ADMIN" | "STOREKEEPER" | "TECHNICIAN" }) {
  return (
    <select name="role" defaultValue={defaultValue} className={inputClass}>
      <option value="ADMIN">{ROLE_LABEL.ADMIN}</option>
      <option value="STOREKEEPER">{ROLE_LABEL.STOREKEEPER}</option>
      <option value="TECHNICIAN">{ROLE_LABEL.TECHNICIAN}</option>
    </select>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-line px-3 py-2">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function Status({ suspended }: { suspended: boolean }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${suspended ? "bg-danger/10 text-danger" : "bg-pine/10 text-pine"}`}>
      {suspended ? "Suspended" : "Active"}
    </span>
  );
}

function SuspendForm({ id, suspended, returnTo }: { id: string; suspended: boolean; returnTo: string }) {
  return (
    <form action={setCompanySuspended}>
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="organizationId" value={id} />
      <input type="hidden" name="suspended" value={suspended ? "no" : "yes"} />
      <SubmitButton tone={suspended ? "ghost" : "danger"}>{suspended ? "Restore" : "Suspend"}</SubmitButton>
    </form>
  );
}
