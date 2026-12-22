export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { FinanceSettings, getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import { isGoogleDriveConfigured, runGoogleDriveBackup } from "@/lib/google-drive-backup";

function isAuthorizedCron(req: NextRequest): boolean {
  const internalToken = process.env.INTERNAL_CRON_TOKEN?.trim();
  if (internalToken && req.headers.get("x-internal-cron")?.trim() === internalToken) return true;
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const querySecret = req.nextUrl?.searchParams?.get("secret")?.trim() || "";
    if (bearer === cronSecret || querySecret === cronSecret) return true;
  }
  return false;
}

export async function GET() {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const settings = await getOrCreateFinanceSettings();
    return NextResponse.json({
      configured: isGoogleDriveConfigured(),
      envFolderConfigured: Boolean(process.env.GOOGLE_DRIVE_FOLDER_ID?.trim()),
      backup: settings.googleDriveBackup || {
        enabled: true,
        folderId: "",
        includeContracts: true,
        includeInvoices: true,
        includeSpreadsheets: true,
      },
    });
  } catch (err: any) {
    console.error("GET /api/backup/google-drive error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load backup status" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isAuthorizedCron(req)) {
      const auth = await requireAdminSession();
      if (!auth.ok) return auth.response;
    }

    if (!isGoogleDriveConfigured()) {
      return NextResponse.json(
        {
          error:
            "Google Drive keys not configured yet. Add GOOGLE_DRIVE_CLIENT_EMAIL and GOOGLE_DRIVE_PRIVATE_KEY in .env (or use Download Full Excel Backup anytime).",
        },
        { status: 400 }
      );
    }

    await connectDB();
    const body = await req.json().catch(() => ({}));
    const result = await runGoogleDriveBackup(body.folderId);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error("POST /api/backup/google-drive error:", err);
    try {
      await FinanceSettings.findOneAndUpdate(
        { key: "default" },
        {
          $set: {
            "googleDriveBackup.lastBackupStatus": `Error: ${err?.message || "Backup failed"}`,
          },
        },
        { upsert: true }
      );
    } catch {}
    return NextResponse.json({ error: err?.message || "Google Drive backup failed" }, { status: 500 });
  }
}
