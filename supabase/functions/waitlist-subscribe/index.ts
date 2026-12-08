// Adds a person who has just joined the waitlist to the MailerLite group "Waitlist".
// Public endpoint (the waitlist page needs no login): it only acts for an email that is
// already saved in waitlist_signups, so it cannot be used to subscribe arbitrary addresses.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const GROUP_NAME = "Waitlist";
const ML_API = "https://connect.mailerlite.com/api";
/** Only sign-ups this recent are synced, which limits replaying old emails. */
const RECENT_MINUTES = 15;
const TIMEOUT_MS = 5000;

const BodySchema = z.object({ email: z.string().trim().toLowerCase().email().max(255) });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const mlFetch = (path: string, key: string, init: RequestInit = {}) =>
  fetch(`${ML_API}${path}`, {
    ...init,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${key}` },
  });

async function findOrCreateGroupId(key: string): Promise<string> {
  const res = await mlFetch(`/groups?filter[name]=${encodeURIComponent(GROUP_NAME)}&limit=50`, key);
  if (!res.ok) throw new Error(`group lookup failed [${res.status}]: ${await res.text()}`);
  const { data } = (await res.json()) as { data?: { id: string; name: string }[] };
  const match = (data ?? []).find((g) => g.name.trim().toLowerCase() === GROUP_NAME.toLowerCase());
  if (match) return match.id;

  const created = await mlFetch("/groups", key, { method: "POST", body: JSON.stringify({ name: GROUP_NAME }) });
  if (!created.ok) throw new Error(`group create failed [${created.status}]: ${await created.text()}`);
  return ((await created.json()) as { data: { id: string } }).data.id;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { email } = parsed.data;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const since = new Date(Date.now() - RECENT_MINUTES * 60_000).toISOString();
  const { data: signup, error: lookupError } = await admin
    .from("waitlist_signups")
    .select("id")
    .eq("email", email)
    .gte("created_at", since)
    .maybeSingle();
  if (lookupError) {
    console.error("[waitlist-subscribe] lookup failed:", lookupError.message);
    return json({ synced: false, reason: "lookup_failed" });
  }
  // Same answer whether or not the email is on the list, so the endpoint reveals nothing.
  if (!signup) return json({ synced: false, reason: "not_synced" });

  const key = Deno.env.get("MAILERLITE_API_KEY");
  if (!key) {
    console.error("[waitlist-subscribe] MAILERLITE_API_KEY not set");
    return json({ synced: false, reason: "not_synced" });
  }

  // The signup is already saved: a MailerLite failure is logged, never surfaced as an error.
  try {
    const groupId = await findOrCreateGroupId(key);
    const res = await mlFetch("/subscribers", key, {
      method: "POST",
      body: JSON.stringify({ email, groups: [groupId] }),
    });
    if (!res.ok) throw new Error(`subscribe failed [${res.status}]: ${await res.text()}`);
    await res.body?.cancel();
    return json({ synced: true });
  } catch (err) {
    console.error("[waitlist-subscribe] MailerLite error:", err instanceof Error ? err.message : String(err));
    return json({ synced: false, reason: "not_synced" });
  }
});
