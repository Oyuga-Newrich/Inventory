import { updateOrganization } from "@/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { Card, Field, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { planLabel } from "@/lib/plans";
import { requireRole } from "@/lib/session";

export default async function CompanyPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["ADMIN"]);
  const params = await searchParams;
  const organization = await prisma.organization.findUniqueOrThrow({
    where: { id: user.organizationId },
  });

  return (
    <div>
      <PageHeader
        title="Company"
        description="This workspace is private to your company. Other companies cannot see its stock or people."
      />
      <Flash error={params.error} ok={params.ok} />
      <Card title="Workspace">
        <form action={updateOrganization} className="grid max-w-md gap-4">
          <input type="hidden" name="returnTo" value="/company" />
          <Field label="Company name">
            <input name="name" required defaultValue={organization.name} className={inputClass} />
          </Field>
          <p className="text-sm text-ink-soft">Plan: {planLabel(organization.plan)}</p>
          <div>
            <SubmitButton>Save name</SubmitButton>
          </div>
        </form>
      </Card>
    </div>
  );
}
