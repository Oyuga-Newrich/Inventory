"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { assignTeamVehicle, createTeamMember, deleteTeamMember, resetTeamPassword, setTeamDeactivated, updateTeamNickname, updateTeamRole } from "@/actions/auth";
import { ChoiceField } from "@/components/choice-field";
import { SubmitButton } from "@/components/submit-button";
import { Field, inputClass } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/labels";
import { shiftDayKey } from "@/lib/jobs";
import { workDayKey } from "@/lib/workday";

type TeamRole = "ADMIN" | "NOC" | "STOREKEEPER" | "TECHNICIAN";

export type TeamMemberRow = {
  id: string;
  name: string;
  nickname: string;
  email: string;
  role: TeamRole;
  vehicleId: string | null;
  vehicle: string | null;
  deactivated: boolean;
  lastActive: string | null;
  isYou: boolean;
};

type TeamVehicle = { id: string; name: string; plate: string };

const ROLE_OPTIONS = [
  { value: "ADMIN", label: "Admin" },
  { value: "NOC", label: "NOC" },
  { value: "STOREKEEPER", label: "Storekeeper" },
  { value: "TECHNICIAN", label: "Technician" },
];

const ROLE_TONE: Record<TeamRole, string> = {
  ADMIN: "bg-pine/15 text-pine",
  NOC: "bg-kodi-orange/15 text-kodi-orange",
  STOREKEEPER: "bg-amber/15 text-amber",
  TECHNICIAN: "bg-pine/15 text-pine",
};

export function TeamBoard({
  description,
  members,
  vehicles,
}: {
  description: string;
  members: TeamMemberRow[];
  vehicles: TeamVehicle[];
}) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<"all" | TeamRole>("all");
  const [adding, setAdding] = useState(false);
  const [roles, setRoles] = useState(false);
  const [menu, setMenu] = useState<{ id: string; top: number; right: number } | null>(null);
  const [editing, setEditing] = useState<TeamMemberRow | null>(null);
  const [assigning, setAssigning] = useState<TeamMemberRow | null>(null);
  const [resetting, setResetting] = useState<TeamMemberRow | null>(null);
  const [naming, setNaming] = useState<TeamMemberRow | null>(null);
  const [deactivating, setDeactivating] = useState<TeamMemberRow | null>(null);
  const [deleting, setDeleting] = useState<TeamMemberRow | null>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return members.filter((member) => {
      if (role !== "all" && member.role !== role) return false;
      if (!needle) return true;
      return (
        member.name.toLowerCase().includes(needle) ||
        member.nickname.toLowerCase().includes(needle) ||
        member.email.toLowerCase().includes(needle)
      );
    });
  }, [members, query, role]);

  function openMenu(id: string, rect: DOMRect) {
    setMenu((current) =>
      current?.id === id ? null : { id, top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) },
    );
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <header className="min-w-0 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
          <p className="mt-1 break-words text-sm text-ink-soft">{description}</p>
        </header>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRoles(true)}
            className="inline-flex min-h-11 items-center rounded-md border border-line bg-card px-4 py-2 text-sm font-medium text-ink md:min-h-0"
          >
            Roles and permissions
          </button>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex min-h-11 items-center rounded-md bg-pine px-4 py-2 text-sm font-medium text-white hover:bg-pine-dark md:min-h-0"
          >
            + Add member
          </button>
        </div>
      </div>

      <section className="min-w-0 rounded-xl border border-line bg-card">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name or email..."
            aria-label="Search name or email"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <ChoiceField
            label="All roles"
            value={role}
            onChange={(next) => setRole(next as "all" | TeamRole)}
            className="w-full sm:w-40"
            options={[
              { value: "all", label: "All roles" },
              { value: "ADMIN", label: "Admin" },
              { value: "NOC", label: "NOC" },
              { value: "STOREKEEPER", label: "Storekeeper" },
              { value: "TECHNICIAN", label: "Technician" },
            ]}
          />
        </div>
        {visible.length === 0 ? (
          <p className="px-4 py-8 text-sm text-ink-soft md:hidden">No one matches this search.</p>
        ) : (
          <ul className="divide-y divide-line md:hidden">
            {visible.map((member) => (
              <li key={member.id} className="flex items-start gap-3 px-3 py-3">
                <span className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${ROLE_TONE[member.role]}`}>
                  {initials(member.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {member.name}
                    {member.isYou ? <span className="font-normal text-ink-soft"> (you)</span> : null}
                  </p>
                  {member.nickname ? <p className="text-xs text-ink-soft">Shown as {member.nickname}</p> : null}
                  <p className="truncate text-xs text-ink-soft">{member.email}</p>
                  <p className="mt-1 text-sm text-ink-soft">
                    {ROLE_LABEL[member.role]}
                    {member.vehicle ? ` · ${member.vehicle}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {member.deactivated ? "Deactivated" : "Active"} · {formatLastActive(member.lastActive)}
                  </p>
                </div>
                <MemberMenuButton member={member} open={menu?.id === member.id} onOpen={openMenu} />
              </li>
            ))}
          </ul>
        )}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-ink-soft">
              <tr>
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-3 py-3 font-medium">Role</th>
                <th className="px-3 py-3 font-medium">Vehicle</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 font-medium">Last active</th>
                <th className="px-3 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-ink-soft">
                    No one matches this search.
                  </td>
                </tr>
              ) : (
                visible.map((member) => (
                  <tr key={member.id} className="border-t border-line">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className={`grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold ${ROLE_TONE[member.role]}`}>
                          {initials(member.name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {member.name}
                            {member.isYou ? <span className="font-normal text-ink-soft"> (you)</span> : null}
                          </span>
                          {member.nickname ? <span className="block text-xs text-ink-soft">Shown as {member.nickname}</span> : null}
                          <span className="block truncate text-xs text-ink-soft">{member.email}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${ROLE_TONE[member.role]}`}>
                        {ROLE_LABEL[member.role]}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs">{member.vehicle ?? "—"}</td>
                    <td className="px-3 py-3">
                      {member.deactivated ? (
                        <span className="inline-flex rounded-full bg-danger/10 px-2 py-0.5 text-xs font-medium text-danger">Deactivated</span>
                      ) : (
                        <span className="inline-flex rounded-full bg-pine/10 px-2 py-0.5 text-xs font-medium text-pine">Active</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-ink-soft">{formatLastActive(member.lastActive)}</td>
                    <td className="relative px-3 py-3 text-right">
                      <MemberMenuButton member={member} open={menu?.id === member.id} onOpen={openMenu} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {menu && typeof document !== "undefined"
        ? createPortal(
            <MemberMenu
              member={members.find((item) => item.id === menu.id) ?? null}
              top={menu.top}
              right={menu.right}
              onClose={() => setMenu(null)}
              onEdit={(member) => {
                setMenu(null);
                setEditing(member);
              }}
              onAssign={(member) => {
                setMenu(null);
                setAssigning(member);
              }}
              onReset={(member) => {
                setMenu(null);
                setResetting(member);
              }}
              onNickname={(member) => {
                setMenu(null);
                setNaming(member);
              }}
              onDeactivate={(member) => {
                setMenu(null);
                setDeactivating(member);
              }}
              onDelete={(member) => {
                setMenu(null);
                setDeleting(member);
              }}
            />,
            document.body,
          )
        : null}

      {roles ? (
        <Dialog title="Roles and permissions" onClose={() => setRoles(false)} wide hideClose>
          <p className="text-sm text-ink-soft">What each role can do. Assign roles from a member&apos;s menu.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink-soft">
                <tr>
                  <th className="py-2 pr-3 font-medium">Permission</th>
                  <th className="px-2 py-2 text-center font-medium">Admin</th>
                  <th className="px-2 py-2 text-center font-medium">NOC</th>
                  <th className="px-2 py-2 text-center font-medium">Storekeeper</th>
                  <th className="px-2 py-2 text-center font-medium">Technician</th>
                </tr>
              </thead>
              <tbody>
                {PERMISSIONS.map((row) => (
                  <tr key={row.label} className="border-t border-line">
                    <td className="py-2.5 pr-3">{row.label}</td>
                    {PERMISSION_ROLES.map((role) => (
                      <td key={role} className="px-2 py-2.5 text-center">
                        {row.allow.includes(role) ? (
                          <span className="text-pine" aria-label={`${ROLE_LABEL[role]} allowed`}>
                            ✓
                          </span>
                        ) : (
                          <span className="text-ink-soft" aria-label={`${ROLE_LABEL[role]} not allowed`}>
                            —
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={() => setRoles(false)} className="rounded-md bg-pine px-4 py-2 text-sm font-medium text-white">
              Close
            </button>
          </div>
        </Dialog>
      ) : null}

      {adding ? (
        <Dialog title="Add member" onClose={() => setAdding(false)}>
          <form action={createTeamMember} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/team" />
            <Field label="Name">
              <input name="name" required autoFocus className={inputClass} />
            </Field>
            <Field label="Email">
              <input name="email" type="email" required className={inputClass} />
            </Field>
            <Field label="Password">
              <input name="password" type="password" required minLength={8} className={inputClass} />
            </Field>
            <Field label="Role">
              <ChoiceField name="role" label="Role" defaultValue="TECHNICIAN" options={ROLE_OPTIONS} />
            </Field>
            <p className="text-sm text-ink-soft">They can sign in with this password. Their status is Active.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdding(false)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton>Add member</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {editing ? (
        <Dialog title="Edit role" onClose={() => setEditing(null)}>
          <p className="mb-3 text-sm text-ink-soft">{editing.name}</p>
          <form action={updateTeamRole} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/team" />
            <input type="hidden" name="userId" value={editing.id} />
            <Field label="Role">
              <ChoiceField name="role" label="Role" defaultValue={editing.role} options={ROLE_OPTIONS} />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton>Save role</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {assigning ? (
        <Dialog title="Assign vehicle" onClose={() => setAssigning(null)}>
          <form action={assignTeamVehicle} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/team" />
            <input type="hidden" name="userId" value={assigning.id} />
            <p className="text-sm text-ink-soft">{assigning.name}</p>
            {vehicles.length === 0 ? (
              <p className="text-sm text-ink-soft">Add a vehicle before you can assign one.</p>
            ) : (
              <Field label="Vehicle">
                <ChoiceField
                  name="vehicleId"
                  label="Vehicle"
                  defaultValue={assigning.vehicleId ?? ""}
                  options={[
                    { value: "", label: "No vehicle" },
                    ...vehicles.map((vehicle) => ({ value: vehicle.id, label: `${vehicle.name} · ${vehicle.plate}` })),
                  ]}
                />
              </Field>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAssigning(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton disabled={vehicles.length === 0}>Save</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {naming ? (
        <Dialog title="Nickname" onClose={() => setNaming(null)}>
          <form action={updateTeamNickname} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/team" />
            <input type="hidden" name="userId" value={naming.id} />
            <p className="text-sm text-ink-soft">
              This name is used on the day page and beside the car. Leave it blank to use the first word of {naming.name}&apos;s name.
            </p>
            <Field label="Nickname">
              <input name="nickname" defaultValue={naming.nickname} maxLength={24} autoFocus placeholder="How the crew should see them" className={inputClass} />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNaming(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton>Save nickname</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {resetting ? (
        <Dialog title={resetting.isYou ? "Change password" : "Reset password"} onClose={() => setResetting(null)}>
          <form action={resetTeamPassword} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/team" />
            <input type="hidden" name="userId" value={resetting.id} />
            <p className="text-sm text-ink-soft">
              {resetting.isYou
                ? "Set a new password for your account."
                : `Set a new password for ${resetting.name} and give it to them.`}
            </p>
            <Field label="New password">
              <input name="password" type="password" required minLength={8} autoFocus className={inputClass} />
            </Field>
            <Field label="Confirm new password">
              <input name="confirmPassword" type="password" required minLength={8} className={inputClass} />
            </Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetting(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton>Set password</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {deactivating ? (
        <Dialog title={deactivating.deactivated ? `Activate ${deactivating.name}` : `Deactivate ${deactivating.name}`} onClose={() => setDeactivating(null)}>
          <form action={setTeamDeactivated} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/team" />
            <input type="hidden" name="userId" value={deactivating.id} />
            <input type="hidden" name="deactivated" value={deactivating.deactivated ? "no" : "yes"} />
            <p className="text-sm text-ink-soft">
              {deactivating.deactivated
                ? "They will be able to sign in again."
                : "They will not be able to sign in. Their history stays. You can activate them later."}
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" value="yes" required className="size-4" />
              {deactivating.deactivated ? "Activate this account" : "Deactivate this account"}
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeactivating(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton tone={deactivating.deactivated ? "primary" : "danger"}>
                {deactivating.deactivated ? "Activate" : "Deactivate"}
              </SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}

      {deleting ? (
        <Dialog title={`Delete ${deleting.name}`} onClose={() => setDeleting(null)}>
          <form action={deleteTeamMember} className="grid gap-3">
            <input type="hidden" name="returnTo" value="/team" />
            <input type="hidden" name="userId" value={deleting.id} />
            <p className="text-sm text-ink-soft">
              {deleting.name} will be removed from the team and will not be able to sign in. Their past movements stay in history.
            </p>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="confirm" value="yes" required className="size-4" />
              Delete this account
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(null)} className="rounded-md border border-line bg-card px-3 py-2 text-sm">
                Cancel
              </button>
              <SubmitButton tone="danger">Delete</SubmitButton>
            </div>
          </form>
        </Dialog>
      ) : null}
    </div>
  );
}

function MemberMenu({
  member,
  top,
  right,
  onClose,
  onEdit,
  onAssign,
  onReset,
  onNickname,
  onDeactivate,
  onDelete,
}: {
  member: TeamMemberRow | null;
  top: number;
  right: number;
  onClose: () => void;
  onEdit: (member: TeamMemberRow) => void;
  onAssign: (member: TeamMemberRow) => void;
  onReset: (member: TeamMemberRow) => void;
  onNickname: (member: TeamMemberRow) => void;
  onDeactivate: (member: TeamMemberRow) => void;
  onDelete: (member: TeamMemberRow) => void;
}) {
  if (!member) return null;
  return (
    <>
      <button type="button" aria-label="Close menu" className="fixed inset-0 z-20 cursor-default" onClick={onClose} />
      <div
        className="fixed z-30 w-52 rounded-lg border border-line bg-card py-1 text-left shadow-xl"
        style={{ top, right }}
      >
        {member.isYou ? (
          <>
            <MenuButton onClick={() => onNickname(member)}>Nickname...</MenuButton>
            <MenuButton onClick={() => onReset(member)}>Change password</MenuButton>
          </>
        ) : (
          <>
            <MenuButton onClick={() => onEdit(member)}>Edit role...</MenuButton>
            {member.role === "TECHNICIAN" ? <MenuButton onClick={() => onAssign(member)}>Assign vehicle...</MenuButton> : null}
            <MenuButton onClick={() => onNickname(member)}>Nickname...</MenuButton>
            <MenuButton onClick={() => onReset(member)}>Reset password</MenuButton>
            <MenuButton danger={!member.deactivated} onClick={() => onDeactivate(member)}>
              {member.deactivated ? "Activate..." : "Deactivate..."}
            </MenuButton>
            <MenuButton danger onClick={() => onDelete(member)}>
              Delete...
            </MenuButton>
          </>
        )}
      </div>
    </>
  );
}

function MenuButton({
  children,
  onClick,
  danger = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block w-full border-t border-line px-3 py-2 text-left text-sm first:border-t-0 hover:bg-paper ${danger ? "text-danger" : ""}`}
    >
      {children}
    </button>
  );
}

const PERMISSION_ROLES = ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] as const;

const PERMISSIONS: { label: string; allow: readonly TeamRole[] }[] = [
  { label: "View dashboard and history", allow: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { label: "Receive stock", allow: ["ADMIN", "STOREKEEPER"] },
  { label: "Dispatch stock", allow: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { label: "Move stock between warehouses", allow: ["ADMIN", "STOREKEEPER"] },
  { label: "Manage products", allow: ["ADMIN"] },
  { label: "Manage vehicles and loading", allow: ["ADMIN", "STOREKEEPER"] },
  { label: "Manage customers", allow: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { label: "Schedule and edit jobs", allow: ["ADMIN", "NOC", "STOREKEEPER"] },
  { label: "Send a follow-up to the office before completing a job", allow: ["TECHNICIAN"] },
  { label: "Complete jobs", allow: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { label: "View service charges and work out quotes", allow: ["ADMIN", "NOC", "STOREKEEPER", "TECHNICIAN"] },
  { label: "Add and edit service charges", allow: ["ADMIN", "NOC"] },
  { label: "Record installs on a car", allow: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { label: "Use equipment from the car and note where", allow: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { label: "Move equipment to another car", allow: ["ADMIN", "STOREKEEPER", "TECHNICIAN"] },
  { label: "Record use from a warehouse", allow: ["ADMIN", "NOC", "STOREKEEPER"] },
  { label: "Add a hotspot", allow: ["ADMIN", "NOC", "STOREKEEPER"] },
  { label: "Install at a hotspot from a warehouse", allow: ["ADMIN", "NOC", "STOREKEEPER"] },
  { label: "Retire serial units", allow: ["ADMIN", "STOREKEEPER"] },
  { label: "Correct a wrong used or retired entry", allow: ["ADMIN"] },
  { label: "Delete warehouses", allow: ["ADMIN"] },
  { label: "Add and manage team", allow: ["ADMIN"] },
  { label: "Company settings", allow: ["ADMIN"] },
];

function Dialog({
  title,
  onClose,
  wide = false,
  hideClose = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  hideClose?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 px-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[90vh] w-full overflow-y-auto rounded-xl border border-line bg-card p-5 text-ink shadow-xl ${wide ? "max-w-3xl" : "max-w-md"}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          {hideClose ? null : (
            <button type="button" onClick={onClose} className="text-sm font-medium text-pine">
              Close
            </button>
          )}
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function MemberMenuButton({
  member,
  open,
  onOpen,
}: {
  member: TeamMemberRow;
  open: boolean;
  onOpen: (id: string, rect: DOMRect) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Actions for ${member.name}`}
      aria-expanded={open}
      onClick={(event) => onOpen(member.id, event.currentTarget.getBoundingClientRect())}
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink hover:bg-paper"
    >
      <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
        <circle cx="4" cy="10" r="1.5" />
        <circle cx="10" cy="10" r="1.5" />
        <circle cx="16" cy="10" r="1.5" />
      </svg>
    </button>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatLastActive(iso: string | null) {
  if (!iso) return "None";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "None";
  const today = workDayKey();
  const day = workDayKey(date);
  if (day === today) {
    const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000));
    if (minutes < 1) return "Just now";
    if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 12) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
    return "Today";
  }
  if (day === shiftDayKey(today, -1)) return "Yesterday";
  const age = dayAge(today, day);
  if (age >= 0 && age < 7) {
    return new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "Africa/Nairobi" }).format(date);
  }
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "Africa/Nairobi" }).format(date);
}

function dayAge(today: string, day: string) {
  const [ty, tm, td] = today.split("-").map(Number);
  const [dy, dm, dd] = day.split("-").map(Number);
  const start = Date.UTC(dy, dm - 1, dd);
  const end = Date.UTC(ty, tm - 1, td);
  return Math.round((end - start) / 86400000);
}
