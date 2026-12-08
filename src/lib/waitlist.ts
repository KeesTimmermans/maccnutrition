import { z } from "zod";

/** Everything the owner may want to change about the waitlist offer lives here. */
export const WAITLIST = {
  launchLabel: "Relaunching 10 January 2027",
  /** The first this-many sign-ups earn the early reward, when there is one. */
  rewardSpots: 10,
  /** No extra reward for early sign-ups at the moment: set both lines to bring one back. */
  earlyReward: null as string | null,
  earlyRewardYou: null as string | null,
  everyoneReward: "a 2-week free trial",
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
export const earnsEarlyReward = (
  position: number | null | undefined,
  hasEarlyReward: boolean = !!WAITLIST.earlyReward && !!WAITLIST.earlyRewardYou,
): boolean =>
  hasEarlyReward && typeof position === "number" && Number.isInteger(position) && position >= 1 && position <= WAITLIST.rewardSpots;

/** Postgres unique-violation: the email is already on the list. */
export const isDuplicateSignup = (error: { code?: string } | null | undefined): boolean => error?.code === "23505";

export const waitlistShareText = (pageUrl: string): string =>
  `I just joined the MacNutrition waitlist, eating well made simple: ${pageUrl}`;
