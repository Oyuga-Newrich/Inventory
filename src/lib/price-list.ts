import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { formatPrice, priceAt, priceLine, priceSelections, serviceArea, type WorkPriceItem } from "@/lib/prices";

export function loadWorkPrices(organizationId: string): Promise<WorkPriceItem[]> {
  return prisma.workPrice.findMany({
    where: { organizationId },
    select: { id: true, name: true, price: true, awayPrice: true, unit: true, details: true },
    orderBy: { name: "asc" },
  });
}

export async function jobChargesFrom(organizationId: string, formData: FormData) {
  const picked = priceSelections(formData);
  if (picked.length === 0) return [];
  const area = serviceArea(formData.get("priceArea"));
  const found = await prisma.workPrice.findMany({
    where: { organizationId, id: { in: picked.map((item) => item.id) } },
  });
  if (found.length !== picked.length) throw new AppError("One of those service charges was removed. Choose the work again.");
  return picked.map(({ id, quantity }) => {
    const item = found.find((row) => row.id === id)!;
    return { organizationId, workPriceId: item.id, name: item.name, unit: item.unit, price: priceAt(item, area), quantity, area };
  });
}

/** Records the chosen work at today's prices, so later price edits leave this invoice as it was. */
export async function priceBreakdown(organizationId: string, formData: FormData, charged: number) {
  const picked = priceSelections(formData);
  if (picked.length === 0) return "";
  const area = serviceArea(formData.get("priceArea"));
  const found = await prisma.workPrice.findMany({
    where: { organizationId, id: { in: picked.map((item) => item.id) } },
  });
  if (found.length !== picked.length) throw new AppError("One of those service charges was removed. Choose the work again.");
  let total = 0;
  const lines = picked.map(({ id, quantity }) => {
    const item = found.find((row) => row.id === id)!;
    total += priceAt(item, area) * quantity;
    return priceLine(item, quantity, area);
  });
  if (total !== charged) lines.push(`Service charges total ${formatPrice(total)}, charged ${formatPrice(charged)}`);
  return ["Work charged:", ...lines].join("\n");
}
