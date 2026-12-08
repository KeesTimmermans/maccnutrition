import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { PLANS, TRIAL_DAYS, lookupPromo, normalisePromoCode, parsePlan, type PromoRefusal } from "../_shared/plans.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const logStep = (step: string, details?: any) => {
  const detailsStr = details ? ` - ${JSON.stringify(details)}` : "";
  console.log(`[CREATE-CHECKOUT] ${step}${detailsStr}`);
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { headers: { ...corsHeaders, "Content-Type": "application/json" }, status });

/** Subscriptions already created with this promo (any status), counted from their metadata. */
const countPromoRedemptions = async (stripe: Stripe, code: string): Promise<number> => {
  const res = await stripe.subscriptions.search({ query: `metadata['promo']:'${code}'`, limit: 100 });
  return res.data.length;
};

const normalizeReturnUrl = (raw: string | null) => {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
};

// Stripe redirect URLs cannot preserve hash fragments reliably.
// Instead, append query params to the root URL (before any hash), then let the frontend detect them.
const withCheckoutParam = (baseUrl: string, status: "success" | "cancel") => {
  try {
    const url = new URL(baseUrl);
    url.searchParams.set("checkout", status);
    // Remove hash for the redirect - the frontend will handle routing
    url.hash = "";
    return url.toString();
  } catch {
    // Fallback: simple string append
    const sep = baseUrl.includes("?") ? "&" : "?";
    return `${baseUrl.split("#")[0]}${sep}checkout=${status}`;
  }
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? ""
  );

  try {
    logStep("Function started");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("No authorization header provided");

    const token = authHeader.replace("Bearer ", "");

    // Create a user-scoped client with the Authorization header for reliable auth
    const supabaseUserClient = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data, error } = await supabaseUserClient.auth.getUser(token);
    if (error) throw new Error(`Authentication error: ${error.message}`);

    const user = data.user;
    if (!user?.email) throw new Error("User not authenticated or email not available");
    logStep("User authenticated", { email: user.email });

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    const parsedPlan = parsePlan(body?.plan);
    if (!parsedPlan.ok) {
      return new Response(JSON.stringify({ error: parsedPlan.error }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }
    const plan = parsedPlan.plan;
    logStep("Plan chosen", { plan });

    const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", { apiVersion: "2025-08-27.basil" });

    // Optional promo code (e.g. FIRST10): checked here, never trusted from the client.
    const typedCode = normalisePromoCode(body?.promoCode);
    const promoMatch = typedCode ? lookupPromo(typedCode) : null;
    const refuse = (reason: PromoRefusal) => json({ promo: { valid: false, reason } });
    if (typedCode) {
      if (!promoMatch) return refuse("invalid");
      try {
        const used = await countPromoRedemptions(stripe, promoMatch.code);
        if (used >= promoMatch.promo.maxRedemptions) return refuse("used_up");
      } catch (err) {
        logStep("Promo check failed", { message: err instanceof Error ? err.message : String(err) });
        return refuse("unavailable");
      }
      logStep("Promo accepted", { code: promoMatch.code });
    }
    if (body?.validateOnly === true) {
      return json({
        promo: promoMatch ? { valid: true, code: promoMatch.code, trialDays: promoMatch.promo.trialDays } : null,
      });
    }

    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    let customerId: string | undefined;
    if (customers.data.length > 0) {
      customerId = customers.data[0].id;
      logStep("Existing customer found", { customerId });

      // Prevent creating multiple overlapping subscriptions/trials for the same customer.
      const existingSubs = await stripe.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 10,
      });
      const hasAccess = existingSubs.data.some(
        (s: any) => s?.status === "active" || s?.status === "trialing"
      );

      // A promo trial is for people who have never had a subscription.
      if (promoMatch && existingSubs.data.length > 0 && !hasAccess) return refuse("not_new");

      if (hasAccess) {
        logStep("Customer already subscribed/trialing", {
          customerId,
          statuses: existingSubs.data.map((s: any) => s.status),
        });
        return new Response(JSON.stringify({ url: null, already_subscribed: true }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        });
      }
    }

    const requestedReturnUrl = body?.return_url ?? body?.returnUrl ?? null;
    const origin = req.headers.get("origin") ?? "";

    // Prefer an explicit return_url from the client (more reliable than Origin in embedded browsers)
    const baseReturnUrl =
      normalizeReturnUrl(requestedReturnUrl) ?? (origin ? `${origin}/#/` : "");

    if (!baseReturnUrl) {
      throw new Error("Missing return URL (return_url)");
    }

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      customer_email: customerId ? undefined : user.email,
      line_items: [
        {
          price: PLANS[plan].priceId,
          quantity: 1,
        },
      ],
      mode: "subscription",
      payment_method_collection: "always",
      metadata: promoMatch ? { promo: promoMatch.code } : undefined,
      subscription_data: {
        trial_period_days: promoMatch ? promoMatch.promo.trialDays : TRIAL_DAYS,
        metadata: promoMatch ? { promo: promoMatch.code } : undefined,
        trial_settings: {
          end_behavior: { missing_payment_method: "cancel" },
        },
      },
      payment_intent_data: undefined,
      allow_promotion_codes: !promoMatch,
      success_url: `${baseReturnUrl.replace(/\/?#?\/?$/, "")}/#/post-checkout?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseReturnUrl.replace(/\/?#?\/?$/, "")}/#/pricing`,
    });

    logStep("Checkout session created", { sessionId: session.id });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logStep("ERROR", { message: errorMessage });
    return new Response(JSON.stringify({ error: errorMessage }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
