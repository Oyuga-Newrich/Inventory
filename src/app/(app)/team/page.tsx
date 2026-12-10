import { createTeamMember, deleteTeamMember, updateTeamRole } from "@/actions/auth";
import { SubmitButton } from "@/components/submit-button";
import { Card, Field, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { ROLE_LABEL } from "@/lib/labels";
import { requireRole } from "@/lib/session";

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireRole(["ADMIN"]);
  const params = await searchParams;
  const members = await prisma.user.findMany({
    where: { organizationId: user.organizationId },
    orderBy: { name: "asc" },
  });

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Team"
        description="Admins manage the company. Storekeepers receive stock. Technicians sign in again each day and choose the car they are in. They see only that car, move gear to another car, and add customers with an account number. Their name is stored on those movements."
      />
      <Flash error={params.error} ok={params.ok} />
      <Card title="Add teammate">
        <form action={createTeamMember} className="grid gap-3 md:grid-cols-2">
          <input type="hidden" name="returnTo" value="/team" />
          <Field label="Name">
            <input name="name" required className={inputClass} />
          </Field>
          <Field label="Email">
            <input name="email" type="email" required className={inputClass} />
          </Field>
          <Field label="Password">
            <input name="password" type="password" required minLength={8} className={inputClass} />
          </Field>
          <Field label="Role">
            <select name="role" className={inputClass} defaultValue="TECHNICIAN">
              <option value="ADMIN">Admin</option>
              <option value="STOREKEEPER">Storekeeper</option>
              <option value="TECHNICIAN">Technician</option>
            </select>
          </Field>
          <div className="md:col-span-2">
            <SubmitButton>Create account</SubmitButton>
          </div>
        </form>
      </Card>
      <Card title="People">
        <ul className="grid gap-4 md:hidden">
          {members.map((member) => (
            <li key={member.id} className="border-t border-line pt-3">
              <p className="font-medium">{member.name}</p>
              <p className="break-all text-sm text-ink-soft">{member.email}</p>
              <div className="mt-2">
                {member.id === user.userId ? (
                  <p className="text-sm">{ROLE_LABEL[member.role]} (you)</p>
                ) : (
                  <div className="grid gap-3">
                    <form action={updateTeamRole} className="grid gap-2">
                      <input type="hidden" name="returnTo" value="/team" />
                      <input type="hidden" name="userId" value={member.id} />
                      <select name="role" defaultValue={member.role} className={inputClass}>
                        <option value="ADMIN">Admin</option>
                        <option value="STOREKEEPER">Storekeeper</option>
                        <option value="TECHNICIAN">Technician</option>
                      </select>
                      <SubmitButton tone="ghost">Save role</SubmitButton>
                    </form>
                    <DeleteUserForm userId={member.id} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="py-2 font-medium">Name</th>
                <th className="py-2 font-medium">Email</th>
                <th className="py-2 font-medium">Role</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id} className="border-t border-line">
                  <td className="py-3">{member.name}</td>
                  <td className="py-3">{member.email}</td>
                  <td className="py-3">
                    {member.id === user.userId ? (
                      <span>{ROLE_LABEL[member.role]} (you)</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <form action={updateTeamRole} className="flex flex-wrap items-center gap-2">
                          <input type="hidden" name="returnTo" value="/team" />
                          <input type="hidden" name="userId" value={member.id} />
                          <select name="role" defaultValue={member.role} className={inputClass}>
                            <option value="ADMIN">Admin</option>
                            <option value="STOREKEEPER">Storekeeper</option>
                            <option value="TECHNICIAN">Technician</option>
                          </select>
                          <SubmitButton tone="ghost">Save role</SubmitButton>
                        </form>
                        <DeleteUserForm userId={member.id} />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function DeleteUserForm({ userId }: { userId: string }) {
  return (
    <form action={deleteTeamMember} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="returnTo" value="/team" />
      <input type="hidden" name="userId" value={userId} />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirm" value="yes" required className="size-4" />
        Delete this account
      </label>
      <SubmitButton tone="danger">Delete</SubmitButton>
    </form>
  );
}
