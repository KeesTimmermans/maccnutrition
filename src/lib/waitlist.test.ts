import { describe, it, expect } from "vitest";
import { WAITLIST, waitlistSchema, earnsEarlyReward, isDuplicateSignup, waitlistShareText } from "./waitlist";

describe("waitlist form rules", () => {
  it("requires a valid email", () => {
    expect(waitlistSchema.safeParse({ email: "", struggle: "" }).success).toBe(false);
    expect(waitlistSchema.safeParse({ email: "not-an-email", struggle: "" }).success).toBe(false);
    expect(waitlistSchema.safeParse({ email: "a@b.co", struggle: "" }).success).toBe(true);
  });
  it("stores the email trimmed and lowercase", () => {
    expect(waitlistSchema.parse({ email: "  Jo@Example.COM ", struggle: "" }).email).toBe("jo@example.com");
  });
  it("keeps the struggle optional and limits its length", () => {
    expect(waitlistSchema.parse({ email: "a@b.co", struggle: "   " }).struggle).toBeNull();
    expect(waitlistSchema.parse({ email: "a@b.co", struggle: " Snacking " }).struggle).toBe("Snacking");
    expect(waitlistSchema.safeParse({ email: "a@b.co", struggle: "x".repeat(501) }).success).toBe(false);
  });
});

describe("waitlist reward", () => {
  it("gives everyone a 2-week free trial and no extra early reward", () => {
    expect(WAITLIST.everyoneReward).toBe("a 2-week free trial");
    expect(WAITLIST.earlyReward).toBeNull();
    expect(earnsEarlyReward(1)).toBe(false);
    expect(earnsEarlyReward(10)).toBe(false);
  });
  it("when an early reward is set, it goes to the first 10 sign-ups only", () => {
    expect(WAITLIST.rewardSpots).toBe(10);
    expect(earnsEarlyReward(1, true)).toBe(true);
    expect(earnsEarlyReward(10, true)).toBe(true);
    expect(earnsEarlyReward(11, true)).toBe(false);
    expect(earnsEarlyReward(0, true)).toBe(false);
    expect(earnsEarlyReward(null, true)).toBe(false);
  });
});

describe("waitlist helpers", () => {
  it("treats a repeated email as already on the list, not an error", () => {
    expect(isDuplicateSignup({ code: "23505" })).toBe(true);
    expect(isDuplicateSignup({ code: "42501" })).toBe(false);
    expect(isDuplicateSignup(null)).toBe(false);
  });
  it("builds the share text with the page link", () => {
    expect(waitlistShareText("https://macnutritionapp.co.uk/waitlist")).toBe(
      "I just joined the MacNutrition waitlist, eating well made simple: https://macnutritionapp.co.uk/waitlist",
    );
  });
});
