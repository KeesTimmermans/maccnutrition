import { describe, it, expect } from "vitest";
import {
  TRIAL_DAYS, PLANS, planFromInterval, parsePlan, yearlyPerMonthPence,
  yearlySavingPence, yearlySavingPercent, formatGbp,
  PROMO_CODES, lookupPromo, normalisePromoCode, trialDaysFromEnd,
} from "../../supabase/functions/_shared/plans";

describe("plans", () => {
  it("trial is 14 days", () => expect(TRIAL_DAYS).toBe(14));
  it("prices", () => { expect(PLANS.monthly.pence).toBe(999); expect(PLANS.yearly.pence).toBe(8999); });
  it("yearly per month is 750p", () => expect(yearlyPerMonthPence()).toBe(750));
  it("yearly saving is 2989p", () => expect(yearlySavingPence()).toBe(2989));
  it("yearly saving is 25%", () => expect(yearlySavingPercent()).toBe(25));
  it("formatGbp", () => { expect(formatGbp(8999)).toBe("£89.99"); expect(formatGbp(750)).toBe("£7.50"); expect(formatGbp(2989)).toBe("£29.89"); });
  it("planFromInterval", () => {
    expect(planFromInterval("month")).toBe("monthly");
    expect(planFromInterval("year")).toBe("yearly");
    expect(planFromInterval("week")).toBeNull();
    expect(planFromInterval(null)).toBeNull();
  });
  it("parsePlan defaults to monthly and rejects others", () => {
    expect(parsePlan(undefined)).toEqual({ ok: true, plan: "monthly" });
    expect(parsePlan("yearly")).toEqual({ ok: true, plan: "yearly" });
    expect(parsePlan("monthly")).toEqual({ ok: true, plan: "monthly" });
    expect(parsePlan("lifetime").ok).toBe(false);
    expect(parsePlan(12).ok).toBe(false);
  });
});

describe("promo codes", () => {
  it("FIRST10 gives a 30-day trial to the first 10", () => {
    expect(PROMO_CODES.FIRST10).toEqual({ trialDays: 30, maxRedemptions: 10 });
  });
  it("matches codes case-insensitively and ignores spaces", () => {
    expect(lookupPromo(" first10 ")?.code).toBe("FIRST10");
    expect(lookupPromo("First10")?.promo.trialDays).toBe(30);
  });
  it("rejects unknown, empty and non-string codes", () => {
    expect(lookupPromo("NOPE")).toBeNull();
    expect(lookupPromo("")).toBeNull();
    expect(lookupPromo(undefined)).toBeNull();
    expect(lookupPromo(10)).toBeNull();
    expect(lookupPromo("constructor")).toBeNull();
    expect(lookupPromo("__proto__")).toBeNull();
    expect(normalisePromoCode("   ")).toBeNull();
  });
});

describe("trialDaysFromEnd", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  it("counts the whole days to the trial end", () => {
    expect(trialDaysFromEnd("2027-01-09T12:00:00Z", now)).toBe(30);
    expect(trialDaysFromEnd("2026-12-24T12:00:00Z", now)).toBe(14);
  });
  it("rounds away the few seconds since checkout", () => {
    expect(trialDaysFromEnd("2027-01-09T11:59:40Z", now)).toBe(30);
  });
  it("falls back to the standard trial when missing, invalid or past", () => {
    expect(trialDaysFromEnd(null, now)).toBe(TRIAL_DAYS);
    expect(trialDaysFromEnd("nonsense", now)).toBe(TRIAL_DAYS);
    expect(trialDaysFromEnd("2026-12-01T00:00:00Z", now)).toBe(TRIAL_DAYS);
  });
});
