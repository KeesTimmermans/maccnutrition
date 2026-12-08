import { z } from "zod";

/** Everything the owner may want to change about the waitlist offer lives here. */
export const WAITLIST = {
  launchLabel: "Relaunching 10 January",
  intro:
    "The new MacNutrition launches 10 January. Scan any food for a 1-10 health score, take your Nutrition Score, plan your week with a built-in meal planner and grocery list, and choose habits mode if you'd rather skip the numbers. Join the waitlist to get in first.",
  metaDescription:
    "The new MacNutrition launches 10 January. Join the waitlist: the first 10 sign-ups get 30 days free.",
  /** The first this-many sign-ups earn the early reward. */
  rewardSpots: 10,
  rewardCardEarly: "First 10 sign-ups get 30 days free.",
  rewardCardEveryone: "Everyone else on the list starts with a 14-day free trial.",
  confirmationEarly: "You've earned 30 days free.",
  confirmationEveryone: "You'll get a 14-day free trial at launch.",
};

export const STRUGGLE_MAX_LENGTH = 500;

export const waitlistSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, { message: "Please enter your email address." })
    .max(255, { message: "That email address is too long." })
    .email({ message: "Please enter a valid email address." }),
  struggle: z
    .string()
    .trim()
    .max(STRUGGLE_MAX_LENGTH, { message: `Please keep this under ${STRUGGLE_MAX_LENGTH} characters.` })
    .transform((v) => (v === "" ? null : v))
    .nullable(),
});

export type WaitlistInput = z.infer<typeof waitlistSchema>;

/** Whether this place in the queue earns the early reward. */
export const earnsEarlyReward = (position: number | null | undefined): boolean =>
  typeof position === "number" && Number.isInteger(position) && position >= 1 && position <= WAITLIST.rewardSpots;

/** The reward line on the confirmation screen for this place in the queue. */
export const confirmationRewardText = (position: number | null | undefined): string =>
  earnsEarlyReward(position) ? WAITLIST.confirmationEarly : WAITLIST.confirmationEveryone;

/** Postgres unique-violation: the email is already on the list. */
export const isDuplicateSignup = (error: { code?: string } | null | undefined): boolean => error?.code === "23505";

export const waitlistShareText = (pageUrl: string): string =>
  `I just joined the MacNutrition waitlist, eating well made simple: ${pageUrl}`;
