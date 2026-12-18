import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { NextResponse } from "next/server";

/**
 * Ping léger de la base — appelé par le cron Vercel tous les 3 jours
 * pour éviter la mise en pause (inactivité) sur le free tier Supabase.
 */
export async function GET(request: Request) {
  await connection();
  const auth = request.headers.get("authorization");
  const cronHeader = request.headers.get("x-vercel-cron");
  const secret = process.env.CRON_SECRET;

  const fromVercelCron = cronHeader === "1";
  const fromSecret =
    Boolean(secret) && auth === `Bearer ${secret}`;

  if (!fromVercelCron && !fromSecret) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: "Missing Supabase env" },
      { status: 500 },
    );
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const started = Date.now();
  const { error, count } = await supabase
    .from("team_profile")
    .select("id", { count: "exact", head: true });

  if (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error.message,
        ms: Date.now() - started,
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    pinged: "team_profile",
    rows: count ?? 0,
    ms: Date.now() - started,
    at: new Date().toISOString(),
  });
}
