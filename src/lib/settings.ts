import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";

export const SETTING_LISTS = [
  {
    kind: "SITE_NAME",
    title: "Site names",
    hint: "People pick one of these when they add a customer site.",
    placeholder: "Home",
    max: 80,
  },
  {
    kind: "CATEGORY",
    title: "Product categories",
    hint: "People pick one of these when they add or edit a product.",
    placeholder: "ONT",
    max: 40,
  },
  {
    kind: "UNIT",
    title: "Units",
    hint: "People pick one of these for how a product is counted, such as each or m.",
    placeholder: "each",
    max: 20,
  },
] as const;

export type SettingKind = (typeof SETTING_LISTS)[number]["kind"];

export function settingList(kind: string) {
  return SETTING_LISTS.find((list) => list.kind === kind);
}

export async function settingValues(organizationId: string, kind: SettingKind) {
  const rows = await prisma.settingOption.findMany({
    where: { organizationId, kind },
    orderBy: { value: "asc" },
  });
  return rows.map((row) => row.value);
}

export async function assertSettingValue(
  organizationId: string,
  kind: SettingKind,
  value: string,
  label: string,
  alsoAllow?: string,
) {
  const values = await settingValues(organizationId, kind);
  if (kind === "SITE_NAME" && values.length === 0) {
    throw new AppError("Add site names in Settings before creating a site");
  }
  if (values.length === 0) return;
  const allowed = values.some((item) => item.toLowerCase() === value.toLowerCase());
  const kept = alsoAllow && alsoAllow.toLowerCase() === value.toLowerCase();
  if (!allowed && !kept) throw new AppError(`Choose a ${label} from Settings`);
}
