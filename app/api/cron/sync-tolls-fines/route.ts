export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import { hasAnyConfiguredPortalApi, syncConfiguredPortals } from "@/lib/portal-sync";

function isAuthorizedCronRequest(req: NextRequest): boolean {
  const internalToken = process.env.INTERNAL_CRON_TOKEN?.trim();
  const providedInternal = req.headers.get("x-internal-cron")?.trim();
  if (internalToken && providedInternal && providedInternal === internalToken) {
    return true;
  }

  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const querySecret = req.nextUrl?.searchParams?.get("secret")?.trim() || "";
    if (bearer === cronSecret || querySecret === cronSecret) {
      return true;
    }
  }

  return false;
}

async function handleAutoSync(req: NextRequest) {
  try {
    if (!isAuthorizedCronRequest(req)) {
      const auth = await requireAdminSession();
      if (!auth.ok) return auth.response;
    }

    const force = req.nextUrl?.searchParams?.get("force") === "true";

    if (!hasAnyConfiguredPortalApi()) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "No live portal API keys configured yet (add RTA_TARS_BASE_URL and RTA_TARS_API_KEY in .env).",
      });
    }

    await connectDB();
    const settings = await getOrCreateFinanceSettings();
    if (!force && settings.autoSyncEnabled === false) {
      return NextResponse.json({
        success: true,
        skipped: true,
        reason: "Automatic background sync is paused in Finance Settings.",
      });
    }

    const result = await syncConfiguredPortals({
      provider: req.nextUrl?.searchParams?.get("provider") || "all",
      triggeredBy: "Automatic RTA TARS Sync",
    });

    return NextResponse.json({
      success: true,
      skipped: false,
      syncedAt: new Date().toISOString(),
      portalReports: result.portalReports,
      inserted: result.ingestResult.inserted,
      matchedCount: result.ingestResult.matchedCount,
      postReturnNewCount: result.ingestResult.postReturnNewCount,
      autoInvoicedCount: result.autoInvoicedCount,
    });
  } catch (err: any) {
    console.error("Cron /api/cron/sync-tolls-fines error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to execute automatic tolls/fines sync" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleAutoSync(req);
}

export async function POST(req: NextRequest) {
  return handleAutoSync(req);
}
