// Single source for membership plans, prices and trial length.
// Pure TS (no Deno imports): shared by edge functions, the app and vitest.

export const TRIAL_DAYS = 14;

export type PlanId = "monthly" | "yearly";
export type PlanInterval = "month" | "year";

export interface Plan {
  priceId: string;
  pence: number;
  interval: PlanInterval;
}

export const PLANS: Record<PlanId, Plan> = {
  monthly: { priceId: "price_1SgrQ5EhSXv7TD1NMX0Yqbt8", pence: 999, interval: "month" },
  yearly: { priceId: "price_1UfdMsEhSXv7TD1NPtUURVAN", pence: 8999, interval: "year" },
};

export const DEFAULT_PLAN: PlanId = "monthly";

export function planFromInterval(interval: PlanInterval): PlanId;
export function planFromInterval(interval: string | null | undefined): PlanId | null;
export function planFromInterval(interval: string | null | undefined): PlanId | null {
  if (interval === "month") return "monthly";
  if (interval === "year") return "yearly";
  return null;
}

/** Validates the optional `plan` field of a create-checkout body. */
export function parsePlan(value: unknown): { ok: true; plan: PlanId } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, plan: DEFAULT_PLAN };
  if (value === "monthly" || value === "yearly") return { ok: true, plan: value };
  return { ok: false, error: 'plan must be "monthly" or "yearly"' };
}

export const yearlyPerMonthPence = (): number => Math.round(PLANS.yearly.pence / 12);
export const yearlySavingPence = (): number => PLANS.monthly.pence * 12 - PLANS.yearly.pence;
export const yearlySavingPercent = (): number =>
  Math.round((yearlySavingPence() / (PLANS.monthly.pence * 12)) * 100);

export const formatGbp = (pence: number): string => `£${(pence / 100).toFixed(2)}`;

export const planPriceLabel = (plan: PlanId): string =>
  `${formatGbp(PLANS[plan].pence)}/${PLANS[plan].interval}`;

/** Promo codes: a longer free trial for a limited number of sign-ups. Matched case-insensitively. */
export interface PromoCode {
  trialDays: number;
  maxRedemptions: number;
}

export const PROMO_CODES: Record<string, PromoCode> = {
  FIRST10: { trialDays: 30, maxRedemptions: 10 },
};

export const normalisePromoCode = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim().toUpperCase() : null;

/** The promo for a typed code, or null when the code is empty or unknown. */
export function lookupPromo(value: unknown): { code: string; promo: PromoCode } | null {
  const code = normalisePromoCode(value);
  if (!code || !Object.prototype.hasOwnProperty.call(PROMO_CODES, code)) return null;
  return { code, promo: PROMO_CODES[code] };
}

export type PromoRefusal = "invalid" | "used_up" | "not_new" | "unavailable";

export const PROMO_REFUSAL_MESSAGES: Record<PromoRefusal, string> = {
  invalid: "That code isn't valid.",
  used_up: "Sorry, that code has been used up.",
  not_new: "That code is only for new members.",
  unavailable: "We couldn't check that code. Try again, or carry on with the standard trial.",
};

/** Whole days between now and a trial end (ISO string); falls back to the standard trial. */
export function trialDaysFromEnd(trialEnd: string | null | undefined, now: Date = new Date()): number {
  if (!trialEnd) return TRIAL_DAYS;
  const end = new Date(trialEnd).getTime();
  if (!Number.isFinite(end)) return TRIAL_DAYS;
  const days = Math.round((end - now.getTime()) / 86_400_000);
  return days > 0 ? days : TRIAL_DAYS;
}
