import { describe, it, expect } from "vitest";
import { WAITLIST, waitlistSchema, earnsEarlyReward, confirmationRewardText, isDuplicateSignup, waitlistShareText } from "./waitlist";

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
  it("the first 10 sign-ups earn 30 days free", () => {
    expect(WAITLIST.rewardSpots).toBe(10);
    expect(earnsEarlyReward(1)).toBe(true);
    expect(earnsEarlyReward(10)).toBe(true);
    expect(confirmationRewardText(1)).toBe("You've earned 30 days free.");
    expect(confirmationRewardText(10)).toBe("You've earned 30 days free.");
  });
  it("everyone else gets a 14-day free trial at launch", () => {
    expect(earnsEarlyReward(11)).toBe(false);
    expect(earnsEarlyReward(0)).toBe(false);
    expect(earnsEarlyReward(null)).toBe(false);
    expect(confirmationRewardText(11)).toBe("You'll get a 14-day free trial at launch.");
    expect(confirmationRewardText(null)).toBe("You'll get a 14-day free trial at launch.");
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
