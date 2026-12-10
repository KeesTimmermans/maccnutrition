import { describe, it, expect } from "vitest";
import { postSignupPath, postCheckoutPath, SUBSCRIPTION_EXEMPT_PATHS, afterOnboardingPath, planlessDestination } from "./flowRules";

describe("flowRules", () => {
  it("sends new sign-ups to onboarding, not pricing", () => {
    expect(postSignupPath()).toBe("/onboarding");
  });
  it("after onboarding and the score: pricing without a plan, dashboard with one", () => {
    expect(afterOnboardingPath(false)).toBe("/pricing");
    expect(afterOnboardingPath(true)).toBe("/dashboard");
  });
  it("planless users finish onboarding first, then pick a plan", () => {
    expect(planlessDestination(null)).toBe("loading");
    expect(planlessDestination(false)).toBe("/onboarding");
    expect(planlessDestination(true)).toBe("/pricing");
  });
  it("sends paid users to onboarding until it is complete", () => {
    expect(postCheckoutPath(false)).toBe("/onboarding");
    expect(postCheckoutPath(true)).toBe("/dashboard");
  });
  it("lets unpaid users reach pricing, onboarding and the Nutrition Score", () => {
    expect(SUBSCRIPTION_EXEMPT_PATHS).toContain("/pricing");
    expect(SUBSCRIPTION_EXEMPT_PATHS).toContain("/onboarding");
    expect(SUBSCRIPTION_EXEMPT_PATHS).toContain("/nutrition-score");
  });
  it("still gates the app itself", () => {
    expect(SUBSCRIPTION_EXEMPT_PATHS).not.toContain("/dashboard");
    expect(SUBSCRIPTION_EXEMPT_PATHS).not.toContain("/tools/scan");
  });
});

import { appStateFor } from "./flowRules";
describe("appStateFor", () => {
  it("shows the dashboard when onboarding is complete", () => expect(appStateFor(true)).toBe("dashboard"));
  it("sends to onboarding when not complete (partial baseline row)", () => expect(appStateFor(false)).toBe("onboarding"));
  it("keeps loading while the flag is unknown", () => expect(appStateFor(null)).toBe("loading"));
});

import { landingViewFor } from "./flowRules";
describe("landingViewFor", () => {
  it("signed-out visitors see the landing page", () => expect(landingViewFor(false, false)).toBe("landing"));
  it("signed-in users without a plan get the app, not the landing page", () => expect(landingViewFor(true, false)).toBe("app"));
  it("subscribed users get the app", () => expect(landingViewFor(true, true)).toBe("app"));
});

import { indexViewFor } from "./flowRules";
describe("indexViewFor", () => {
  it("signed-out visitors see the landing page", () =>
    expect(indexViewFor({ signedIn: false, checked: false, error: false, hasPlan: false, onboardingCompleted: true })).toBe("landing"));
  it("signed in, check not finished and no error = loading", () =>
    expect(indexViewFor({ signedIn: true, checked: false, error: false, hasPlan: false, onboardingCompleted: true })).toBe("loading"));
  it("signed in, checked, no error, no plan or trial = pricing", () =>
    expect(indexViewFor({ signedIn: true, checked: true, error: false, hasPlan: false, onboardingCompleted: true })).toBe("pricing"));
  it("signed in, error, no plan = account_error (never pricing or landing)", () =>
    expect(indexViewFor({ signedIn: true, checked: true, error: true, hasPlan: false, onboardingCompleted: true })).toBe("account_error"));
  it("signed in, error before the check finished = account_error", () =>
    expect(indexViewFor({ signedIn: true, checked: false, error: true, hasPlan: false, onboardingCompleted: true })).toBe("account_error"));
  it("signed in with a plan or trial = app", () =>
    expect(indexViewFor({ signedIn: true, checked: true, error: false, hasPlan: true, onboardingCompleted: true })).toBe("app"));
  it("signed in with a plan stays in the app even after an error", () =>
    expect(indexViewFor({ signedIn: true, checked: true, error: true, hasPlan: true, onboardingCompleted: true })).toBe("app"));
});

describe("indexViewFor with onboarding", () => {
  const base = { signedIn: true, checked: true, error: false, hasPlan: false };
  it("no plan and onboarding not done = onboarding", () =>
    expect(indexViewFor({ ...base, onboardingCompleted: false })).toBe("onboarding"));
  it("no plan and onboarding done = pricing", () =>
    expect(indexViewFor({ ...base, onboardingCompleted: true })).toBe("pricing"));
  it("no plan and onboarding flag unknown = loading", () =>
    expect(indexViewFor({ ...base, onboardingCompleted: null })).toBe("loading"));
  it("a plan always gets the app", () =>
    expect(indexViewFor({ ...base, hasPlan: true, onboardingCompleted: false })).toBe("app"));
  it("an account error still shows the retry screen", () =>
    expect(indexViewFor({ ...base, error: true, onboardingCompleted: false })).toBe("account_error"));
});
