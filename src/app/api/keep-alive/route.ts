import { getAdminClient } from "@/lib/supabase/admin";

/**
 * Daily heartbeat so the free Supabase project never looks idle and gets paused (ADR-024).
 * Vercel Cron calls this once a day (see vercel.json); it runs one tiny read.
 *
 * Only Vercel's scheduler may call it: when CRON_SECRET is set, Vercel sends it as a Bearer
 * token and we require it. Without CRON_SECRET we fall back to Vercel's cron user agent.
 */
export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const auth = req.headers.get("authorization");
  const ua = req.headers.get("user-agent") ?? "";
  const allowed = cronSecret ? auth === `Bearer ${cronSecret}` : ua.includes("vercel-cron");
  if (!allowed) return Response.json({ ok: false }, { status: 401 });

  const supabase = getAdminClient();
  if (!supabase) {
    console.error("Keep-alive: Supabase settings are missing.");
    return Response.json({ ok: false, error: "Supabase not configured" }, { status: 500 });
  }

  const { error } = await supabase.from("plans").select("id", { head: true, count: "exact" }).limit(1);
  if (error) {
    // Usually means the project is already paused: restore it in the Supabase dashboard.
    console.error("Keep-alive: Supabase query failed", error.message);
    return Response.json({ ok: false }, { status: 502 });
  }
  return Response.json({ ok: true, at: new Date().toISOString() });
}
