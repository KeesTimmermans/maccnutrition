import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Crown, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PlanPicker } from "@/components/PlanPicker";
import { useAuth } from "@/hooks/useAuth";
import { useOnboarding } from "@/App";
import {
  PROMO_REFUSAL_MESSAGES, TRIAL_DAYS, type PlanId, type PromoRefusal,
} from "../../supabase/functions/_shared/plans";
import macLogo from "@/assets/mac-nutrition-logo.png";

const features = [
  "AI Nutrition Coach with personalized advice",
  "Custom meal plans tailored to your goals",
  "Detailed progress tracking & analytics",
  "Unlimited meal logging & history",
  "Priority support",
];

const Pricing = () => {
  const [loading, setLoading] = useState(false);
  const [plan, setPlan] = useState<PlanId>("yearly");
  const [showCode, setShowCode] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [checkingCode, setCheckingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ code: string; trialDays: number } | null>(null);
  const trialDays = promo?.trialDays ?? TRIAL_DAYS;
  const { signOut, user } = useAuth();
  const { onboardingCompleted } = useOnboarding();
  const navigate = useNavigate();

  const handleLogOut = async () => {
    await signOut();
    navigate("/");
  };

  const getCheckoutReturnUrl = () => {
    const basePath = window.location.pathname.endsWith("/")
      ? window.location.pathname
      : `${window.location.pathname}/`;
    return `${window.location.origin}${basePath}`;
  };

  const applyCode = async () => {
    if (!codeInput.trim()) return;
    setCheckingCode(true);
    setCodeError(null);
    try {
      const { data: { session } } = await supabase.auth.refreshSession();
      if (!session) {
        window.location.hash = "#/auth";
        return;
      }
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { promoCode: codeInput, plan, validateOnly: true },
      });
      if (error) throw error;
      if (data?.promo?.valid) {
        setPromo({ code: data.promo.code, trialDays: data.promo.trialDays });
      } else {
        const reason = (data?.promo?.reason ?? "invalid") as PromoRefusal;
        setPromo(null);
        setCodeError(PROMO_REFUSAL_MESSAGES[reason] ?? PROMO_REFUSAL_MESSAGES.invalid);
      }
    } catch (err) {
      console.error("Promo code error:", err);
      setPromo(null);
      setCodeError(PROMO_REFUSAL_MESSAGES.unavailable);
    } finally {
      setCheckingCode(false);
    }
  };

  const handleSubscribe = async () => {
    setLoading(true);
    try {
      // Force a session refresh to ensure a valid, non-expired token
      const { data: { session } } = await supabase.auth.refreshSession();
      if (!session) {
        window.location.hash = "#/auth";
        return;
      }

      const { data, error } = await supabase.functions.invoke("create-checkout", {
        body: { return_url: getCheckoutReturnUrl(), plan, promoCode: promo?.code },
      });
      if (error) throw error;

      if (data?.promo && data.promo.valid === false) {
        // The code stopped working since it was applied (for example the last slot went).
        const reason = (data.promo.reason ?? "invalid") as PromoRefusal;
        setPromo(null);
        setCodeError(PROMO_REFUSAL_MESSAGES[reason] ?? PROMO_REFUSAL_MESSAGES.invalid);
        return;
      }

      if (data?.already_subscribed) {
        window.location.hash = "#/";
        return;
      }

      if (data?.url) {
        window.location.assign(data.url);
      }
    } catch (err) {
      console.error("Checkout error:", err);
      toast.error("Failed to start checkout. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // The plan screen comes after onboarding and the Nutrition Score.
  if (user && onboardingCompleted === false) return <Navigate to="/onboarding" replace />;
  if (user && onboardingCompleted === null) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm text-center space-y-6">
        <img src={macLogo} alt="MAC Nutrition" className="h-14 mx-auto" style={{ mixBlendMode: "multiply" }} />
        <div>
          <h1 className="text-2xl font-bold text-foreground">Start your {trialDays}-day free trial</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Pick a plan. You won't be charged until your trial ends, and you can cancel anytime.
          </p>
        </div>

        <div className="bg-card rounded-2xl p-6 shadow-soft border border-border space-y-5">
          <div className="flex items-center justify-center gap-2">
            <Crown className="h-5 w-5 text-primary" />
            <span className="font-semibold text-lg text-foreground">MacNutrition Premium</span>
          </div>

          <PlanPicker value={plan} onChange={setPlan} trialDays={trialDays} />

          <ul className="space-y-2 text-left">
            {features.map((f, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                <Check className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                <span>{f}</span>
              </li>
            ))}
          </ul>

          <div className="text-left space-y-2">
            {promo ? (
              <p className="text-sm font-medium text-primary">
                {promo.code} applied: {promo.trialDays} days free.
              </p>
            ) : showCode ? (
              <div className="flex gap-2">
                <Input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Enter code"
                  autoCapitalize="characters"
                  aria-label="Promo code"
                />
                <Button type="button" variant="outline" onClick={applyCode} disabled={checkingCode || !codeInput.trim()}>
                  {checkingCode ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowCode(true)}
                className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Have a code?
              </button>
            )}
            {codeError && <p className="text-xs text-destructive">{codeError}</p>}
          </div>

          <Button onClick={handleSubscribe} className="w-full" size="lg" disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Crown className="mr-2 h-4 w-4" />}
            Start {trialDays}-day free trial
          </Button>
        </div>

        <button
          onClick={handleLogOut}
          className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Log out
        </button>
      </div>
    </div>
  );
};

export default Pricing;
