import { redirect } from "next/navigation";
import { changePassword, updateNickname } from "@/actions/auth";
import { addSettingOption, removeSettingOption } from "@/actions/settings";
import { SubmitButton } from "@/components/submit-button";
import { Card, Empty, Field, Flash, PageHeader, inputClass } from "@/components/ui";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { SETTING_LISTS } from "@/lib/settings";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  if (user.role === "SYSTEM") redirect("/system");
  const showLists = user.role === "ADMIN";
  const canPassword = user.role === "ADMIN" || user.role === "TECHNICIAN" || user.role === "NOC";
  const options = showLists
    ? await prisma.settingOption.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { value: "asc" },
      })
    : [];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Settings"
        description={
          showLists
            ? "Change your password, set the name the crew sees, and manage the lists the rest of the company uses."
            : canPassword
              ? "Set the name the crew sees, and change the password you use to sign in."
              : "Set the name the crew sees on the day page and beside the car."
        }
      />
      <Flash error={params.error} ok={params.ok} />
      <NicknameCard nickname={user.nickname} />
      {canPassword ? <PasswordCard email={user.email} /> : null}
      {showLists ? SETTING_LISTS.map((list) => {
        const values = options.filter((option) => option.kind === list.kind);
        return (
          <Card key={list.kind} title={list.title}>
            <p className="mb-4 text-sm text-ink-soft">{list.hint}</p>
            <form action={addSettingOption} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <input type="hidden" name="returnTo" value="/settings" />
              <input type="hidden" name="kind" value={list.kind} />
              <Field label="Add">
                <input name="value" required className={inputClass} placeholder={list.placeholder} />
              </Field>
              <SubmitButton>Add</SubmitButton>
            </form>
            {values.length === 0 ? (
              <div className="mt-4">
                <Empty>
                  {list.kind === "SITE_NAME"
                    ? "Add a name before anyone can create a site."
                    : "Nothing here yet. That field stays free text until the first value is added."}
                </Empty>
              </div>
            ) : (
              <ul className="mt-4 grid gap-2">
                {values.map((option) => (
                  <li key={option.id} className="flex items-center justify-between gap-3 border-t border-line pt-2">
                    <span className="text-sm">{option.value}</span>
                    <form action={removeSettingOption}>
                      <input type="hidden" name="returnTo" value="/settings" />
                      <input type="hidden" name="optionId" value={option.id} />
                      <SubmitButton tone="ghost">Remove</SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      }) : null}
    </div>
  );
}

function NicknameCard({ nickname }: { nickname: string }) {
  return (
    <Card title="Nickname">
      <p className="mb-4 text-sm text-ink-soft">
        This name is used on your day page and beside the car. Leave it blank to use the first word of your full name.
      </p>
      <form action={updateNickname} className="grid max-w-md gap-3">
        <input type="hidden" name="returnTo" value="/settings" />
        <Field label="Nickname">
          <input name="nickname" defaultValue={nickname} maxLength={24} placeholder="How the crew should see you" className={inputClass} />
        </Field>
        <div>
          <SubmitButton>Save nickname</SubmitButton>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard({ email }: { email: string }) {
  return (
    <Card title="Password">
      <p className="mb-4 text-sm text-ink-soft">{email}</p>
      <form action={changePassword} className="grid max-w-md gap-3">
        <input type="hidden" name="returnTo" value="/settings" />
        <Field label="Current password">
          <input name="currentPassword" type="password" required autoComplete="current-password" className={inputClass} />
        </Field>
        <Field label="New password">
          <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
        </Field>
        <Field label="Confirm new password">
          <input name="confirmPassword" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
        </Field>
        <div>
          <SubmitButton>Change password</SubmitButton>
        </div>
      </form>
    </Card>
  );
}
