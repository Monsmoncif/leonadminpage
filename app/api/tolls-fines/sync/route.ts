export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { syncConfiguredPortals } from "@/lib/portal-sync";

/**
 * Automated UAE Government Authority Sync Endpoint (manual admin trigger).
 * - Uses official RTA TARS / Salik / Darb / Dubai Police API keys when present in environment variables.
 * - Supports explicit `mode: "demo_sample"` only when testing sandbox pipeline against existing fleet plates.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json().catch(() => ({}));

    const result = await syncConfiguredPortals({
      provider: String(body.provider || "all"),
      mode: String(body.mode || ""),
      triggeredBy: auth.user.name || "Admin Sync",
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error("POST /api/tolls-fines/sync error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to sync tolls and fines" },
      { status: 500 }
    );
  }
}
