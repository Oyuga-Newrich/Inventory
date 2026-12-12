export const PLANS = ["trial", "starter", "business"] as const;

export type PlanId = (typeof PLANS)[number];

export const PLAN_LABEL: Record<PlanId, string> = {
  trial: "Trial",
  starter: "Starter",
  business: "Business",
};

export function planLabel(plan: string) {
  return plan in PLAN_LABEL ? PLAN_LABEL[plan as PlanId] : plan;
}

export function isPlan(value: string): value is PlanId {
  return (PLANS as readonly string[]).includes(value);
}
