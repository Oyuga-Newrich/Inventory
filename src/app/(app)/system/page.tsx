import Link from "next/link";
import { deleteCompany, setCompanySuspended } from "@/actions/system";
import { AddCompanyButton } from "@/components/add-company";
import { SubmitButton } from "@/components/submit-button";
import { Flash } from "@/components/ui";
import { prisma } from "@/lib/db";
import { planLabel } from "@/lib/plans";
import { requireRole } from "@/lib/session";

export default async function SystemPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["SYSTEM"]);
  const params = await searchParams;
  const companies = await prisma.organization.findMany({
    where: { id: { not: user.organizationId } },
    orderBy: { name: "asc" },
    include: { _count: { select: { users: true, products: true } } },
  });

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Companies</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-soft">
            Every company on this service. Suspending a company blocks its people from signing in. A
            suspended company can be deleted.
          </p>
        </div>
        <AddCompanyButton />
      </div>
      <Flash error={params.error} ok={params.ok} />
      {companies.length === 0 ? (
        <p className="mt-6 text-sm text-ink-soft">No companies yet.</p>
      ) : (
        <>
          <ul className="mt-4 grid gap-2 md:hidden">
            {companies.map((company) => (
              <li key={company.id} className="rounded-lg border border-line bg-card p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/system/${company.id}`} className="break-words font-medium text-ink">
                      {company.name}
                    </Link>
                    <p className="mt-1 text-sm text-ink-soft">
                      {planLabel(company.plan)} · {company._count.users} {company._count.users === 1 ? "person" : "people"} ·{" "}
                      {company._count.products} {company._count.products === 1 ? "product" : "products"}
                    </p>
                  </div>
                  <Status suspended={company.suspended} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <SuspendForm id={company.id} suspended={company.suspended} />
                  {company.suspended ? <DeleteCompanyForm id={company.id} /> : null}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink-soft">
                <tr className="border-b border-line">
                  <th className="py-2 pr-4 font-medium">Company</th>
                  <th className="py-2 pr-4 font-medium">Plan</th>
                  <th className="py-2 pr-4 font-medium">People</th>
                  <th className="py-2 pr-4 font-medium">Products</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {companies.map((company) => (
                  <tr key={company.id} className="border-b border-line">
                    <td className="py-3 pr-4 font-medium">
                      <Link href={`/system/${company.id}`} className="text-ink">
                        {company.name}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">{planLabel(company.plan)}</td>
                    <td className="py-3 pr-4">{company._count.users}</td>
                    <td className="py-3 pr-4">{company._count.products}</td>
                    <td className="py-3 pr-4">
                      <Status suspended={company.suspended} />
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <SuspendForm id={company.id} suspended={company.suspended} />
                        {company.suspended ? <DeleteCompanyForm id={company.id} /> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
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

function DeleteCompanyForm({ id }: { id: string }) {
  return (
    <form action={deleteCompany} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="organizationId" value={id} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirm" value="yes" required className="size-4" />
        Delete this company
      </label>
      <SubmitButton tone="danger">Delete</SubmitButton>
    </form>
  );
}

function SuspendForm({ id, suspended }: { id: string; suspended: boolean }) {
  return (
    <form action={setCompanySuspended}>
      <input type="hidden" name="returnTo" value="/system" />
      <input type="hidden" name="organizationId" value={id} />
      <input type="hidden" name="suspended" value={suspended ? "no" : "yes"} />
      <SubmitButton tone={suspended ? "ghost" : "danger"}>{suspended ? "Restore" : "Suspend"}</SubmitButton>
    </form>
  );
}
