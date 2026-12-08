import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ScanLine, MessageCircle, Leaf, CalendarCheck, Gift, Share2, Check, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { track } from "@/lib/analytics";
import {
  WAITLIST,
  STRUGGLE_MAX_LENGTH,
  waitlistSchema,
  earnsEarlyReward,
  confirmationRewardText,
  isDuplicateSignup,
  waitlistShareText,
} from "@/lib/waitlist";
import macLogo from "@/assets/mac-nutrition-logo.png";

const PAGE_TITLE = "Join the MacNutrition waitlist: eating well, made simple";

const BENEFITS = [
  { icon: ScanLine, text: "Scan any barcode for a 1-10 health score and better swaps" },
  { icon: MessageCircle, text: "Coach Mac, your AI nutrition coach, on hand" },
  { icon: Leaf, text: "Habits mode or calorie and macro tracking, you choose" },
  { icon: CalendarCheck, text: "A weekly meal planner with a grocery list" },
];

type Joined = { position: number | null; alreadyOnList: boolean };

const Waitlist = () => {
  const [email, setEmail] = useState("");
  const [struggle, setStruggle] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [struggleError, setStruggleError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [joined, setJoined] = useState<Joined | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const previous = document.title;
    document.title = PAGE_TITLE;
    track("waitlist_viewed");
    // This page's own description, put back to the site's one when leaving.
    const metas = ['meta[name="description"]', 'meta[property="og:description"]']
      .map((sel) => document.querySelector<HTMLMetaElement>(sel))
      .filter((m): m is HTMLMetaElement => !!m);
    const previousDescriptions = metas.map((m) => m.content);
    metas.forEach((m) => { m.content = WAITLIST.metaDescription; });
    return () => {
      document.title = previous;
      metas.forEach((m, i) => { m.content = previousDescriptions[i]; });
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    const parsed = waitlistSchema.safeParse({ email, struggle });
    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      setEmailError(errors.email?.[0] ?? null);
      setStruggleError(errors.struggle?.[0] ?? null);
      return;
    }
    setEmailError(null);
    setStruggleError(null);

    setSaving(true);
    try {
      const { error } = await supabase.from("waitlist_signups").insert({
        email: parsed.data.email,
        struggle: parsed.data.struggle,
      });
      const alreadyOnList = isDuplicateSignup(error);
      if (error && !alreadyOnList) {
        setFormError("Something went wrong and you haven't been added yet. Please try again.");
        return;
      }

      const { data: position } = await supabase.rpc("get_waitlist_position", { p_email: parsed.data.email });

      if (!alreadyOnList) {
        // Email list sync runs in the background: the signup is already saved either way.
        void supabase.functions.invoke("waitlist-subscribe", { body: { email: parsed.data.email } }).catch(() => undefined);
        track("waitlist_joined", { early_reward: earnsEarlyReward(position) });
      }
      setJoined({ position: typeof position === "number" ? position : null, alreadyOnList });
    } catch {
      setFormError("Something went wrong and you haven't been added yet. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/waitlist`;
    const text = waitlistShareText(url);
    track("waitlist_shared");
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        // Closing the share sheet is not a failure; anything else falls back to copying.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this to share:", text);
    }
  };

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      <header className="flex justify-center px-5 pt-6 pb-2">
        <img src={macLogo} alt="MacNutrition" className="h-9 w-auto" style={{ mixBlendMode: "multiply" }} />
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-5 pt-4 pb-10 space-y-6">
        <section className="space-y-4 text-center">
          <span className="inline-flex items-center rounded-full bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary">
            {WAITLIST.launchLabel}
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-foreground leading-[1.1] tracking-tight">
            Eating well, made simple.
          </h1>
          <p className="text-base text-muted-foreground leading-relaxed">
            {WAITLIST.intro}
          </p>
        </section>

        {joined ? (
          <section className="rounded-2xl bg-card p-6 shadow-medium text-center space-y-4" aria-live="polite">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <PartyPopper className="h-6 w-6 text-primary" />
            </div>
            <div className="space-y-1">
              <h2 className="text-2xl font-extrabold text-foreground">
                {joined.alreadyOnList ? "You're already on the list" : "You're in!"}
              </h2>
              {joined.position !== null && (
                <p className="text-lg font-semibold text-foreground">You're #{joined.position}</p>
              )}
            </div>
            <p className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground">
              {confirmationRewardText(joined.position)}
            </p>
            <Button variant="outline" size="lg" className="w-full rounded-2xl" onClick={share}>
              {copied ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
              {copied ? "Link copied" : "Share with a friend"}
            </Button>
          </section>
        ) : (
          <form onSubmit={submit} noValidate className="rounded-2xl bg-card p-5 shadow-medium space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="waitlist-email">Email</Label>
              <Input
                id="waitlist-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                placeholder="you@example.com"
                maxLength={255}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={!!emailError}
                aria-describedby={emailError ? "waitlist-email-error" : undefined}
                className="h-12 text-base"
                required
              />
              {emailError && <p id="waitlist-email-error" className="text-sm text-destructive">{emailError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="waitlist-struggle">
                What's your biggest struggle with eating well? <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="waitlist-struggle"
                rows={2}
                maxLength={STRUGGLE_MAX_LENGTH}
                value={struggle}
                onChange={(e) => setStruggle(e.target.value)}
                aria-invalid={!!struggleError}
                className="text-base resize-none"
              />
              {struggleError && <p className="text-sm text-destructive">{struggleError}</p>}
            </div>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <Button type="submit" variant="hero" size="xl" className="w-full text-base rounded-2xl" disabled={saving}>
              {saving ? "Joining…" : "Join the waitlist"}
            </Button>
          </form>
        )}

        <section className="flex gap-3 rounded-2xl border border-primary/20 bg-primary/10 p-4">
          <Gift className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <p className="text-sm leading-relaxed text-foreground">
            <span className="font-semibold">{WAITLIST.rewardCardEarly}</span> {WAITLIST.rewardCardEveryone}
          </p>
        </section>

        <ul className="space-y-3">
          {BENEFITS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card shadow-soft">
                <Icon className="h-5 w-5 text-primary" />
              </span>
              <span className="text-sm font-medium text-foreground">{text}</span>
            </li>
          ))}
        </ul>
      </main>

      <footer className="px-5 pb-8 text-center text-xs text-muted-foreground">
        No spam. One email a week, unsubscribe anytime.{" "}
        <Link to="/privacy-policy" className="font-medium text-primary hover:underline">Privacy policy</Link>
      </footer>
    </div>
  );
};

export default Waitlist;
