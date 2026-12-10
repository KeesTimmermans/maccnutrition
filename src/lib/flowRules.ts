// Signup order: /auth → /onboarding → Nutrition Score → /pricing → /post-checkout → /dashboard.
// People answer the questions first and only meet the card screen once they have their results.

/** Paths reachable without an active subscription or trial. */
export const SUBSCRIPTION_EXEMPT_PATHS = [
  "/.lovable/oauth/consent", "/", "/auth", "/privacy-policy", "/privacy", "/terms",
  "/onboarding", "/nutrition-score",
  "/post-checkout", "/pricing", "/diagnostics", "/reset-password", "/waitlist",
];

export const postSignupPath = (): string => "/onboarding";

/** After onboarding and the Nutrition Score: paid users go to the app, everyone else to the plan screen. */
export const afterOnboardingPath = (hasPlan: boolean): string => (hasPlan ? "/dashboard" : "/pricing");

export type PlanlessDestination = "loading" | "/onboarding" | "/pricing";

/** Where a signed-in user with no plan or trial belongs: finish onboarding first, then pick a plan. */
export const planlessDestination = (onboardingCompleted: boolean | null): PlanlessDestination =>
  onboardingCompleted === null ? "loading" : onboardingCompleted ? "/pricing" : "/onboarding";

export const postCheckoutPath = (onboardingCompleted: boolean): string =>
  onboardingCompleted ? "/dashboard" : "/onboarding";

export type AppStateDecision = "loading" | "onboarding" | "dashboard";

/** Signed-in, subscribed user on "/": the onboarding flag decides, not whether a baseline row exists. */
export const appStateFor = (onboardingCompleted: boolean | null): AppStateDecision =>
  onboardingCompleted === null ? "loading" : onboardingCompleted ? "dashboard" : "onboarding";

export type LandingView = "landing" | "app";

/** "/" view: the landing page is for signed-out visitors only; signed-in users get the app (the subscription gate sends planless users to /pricing). */
export const landingViewFor = (signedIn: boolean, _hasPlan: boolean): LandingView =>
  signedIn ? "app" : "landing";

export type IndexView = "landing" | "loading" | "onboarding" | "pricing" | "account_error" | "app";

/** "/" view: a signed-in user never sees the landing page — a failed check shows a retry screen, never /pricing. No plan yet: onboarding first, then pricing. */
export const indexViewFor = (input: {
  signedIn: boolean;
  checked: boolean;
  error: boolean;
  hasPlan: boolean;
  onboardingCompleted: boolean | null;
}): IndexView => {
  if (!input.signedIn) return "landing";
  if (input.hasPlan) return "app";
  if (input.error) return "account_error";
  if (!input.checked) return "loading";
  const next = planlessDestination(input.onboardingCompleted);
  if (next === "loading") return "loading";
  return next === "/onboarding" ? "onboarding" : "pricing";
};
