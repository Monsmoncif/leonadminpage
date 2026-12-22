export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { FinanceSettings, getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import { getIntegrationStatusSummary } from "@/lib/payment-gateway";

export async function GET() {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const settings = await getOrCreateFinanceSettings();
    const integrations = getIntegrationStatusSummary();

    return NextResponse.json({ settings, integrations });
  } catch (err: any) {
    console.error("GET /api/settings/finance error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load finance settings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();

    const allowedUpdate: Record<string, any> = {};
    if (body.companyName !== undefined) allowedUpdate.companyName = String(body.companyName);
    if (body.companyTrn !== undefined) allowedUpdate.companyTrn = String(body.companyTrn);
    if (body.companyAddress !== undefined) allowedUpdate.companyAddress = String(body.companyAddress);
    if (body.companyPhone !== undefined) allowedUpdate.companyPhone = String(body.companyPhone);
    if (body.vatEnabled !== undefined) allowedUpdate.vatEnabled = Boolean(body.vatEnabled);
    if (body.vatRate !== undefined) allowedUpdate.vatRate = Math.max(0, Number(body.vatRate) || 0);
    if (body.knowledgeFeeAmount !== undefined) allowedUpdate.knowledgeFeeAmount = Math.max(0, Number(body.knowledgeFeeAmount) || 0);
    if (body.salikRule !== undefined) allowedUpdate.salikRule = body.salikRule;
    if (body.darbRule !== undefined) allowedUpdate.darbRule = body.darbRule;
    if (body.finesRule !== undefined) allowedUpdate.finesRule = body.finesRule;
    if (body.parkingRule !== undefined) allowedUpdate.parkingRule = body.parkingRule;
    if (body.paymentGatewayProvider !== undefined) allowedUpdate.paymentGatewayProvider = body.paymentGatewayProvider;
    if (body.autoNotifyCustomerBeforeCharge !== undefined) allowedUpdate.autoNotifyCustomerBeforeCharge = Boolean(body.autoNotifyCustomerBeforeCharge);
    if (body.autoSyncEnabled !== undefined) allowedUpdate.autoSyncEnabled = Boolean(body.autoSyncEnabled);
    if (body.autoSyncIntervalMinutes !== undefined) {
      allowedUpdate.autoSyncIntervalMinutes = Math.min(1440, Math.max(15, Number(body.autoSyncIntervalMinutes) || 60));
    }
    if (body.autoInvoiceOnSync !== undefined) allowedUpdate.autoInvoiceOnSync = Boolean(body.autoInvoiceOnSync);
    if (body.rtaTarsBranchCode !== undefined) allowedUpdate.rtaTarsBranchCode = String(body.rtaTarsBranchCode);
    if (body.rtaTarsEmployeeDid !== undefined) allowedUpdate.rtaTarsEmployeeDid = String(body.rtaTarsEmployeeDid);
    if (body.googleDriveBackup !== undefined && typeof body.googleDriveBackup === "object") {
      const g = body.googleDriveBackup;
      if (g.enabled !== undefined) allowedUpdate["googleDriveBackup.enabled"] = Boolean(g.enabled);
      if (g.folderId !== undefined) allowedUpdate["googleDriveBackup.folderId"] = String(g.folderId || "").trim();
      if (g.includeContracts !== undefined) allowedUpdate["googleDriveBackup.includeContracts"] = Boolean(g.includeContracts);
      if (g.includeInvoices !== undefined) allowedUpdate["googleDriveBackup.includeInvoices"] = Boolean(g.includeInvoices);
      if (g.includeSpreadsheets !== undefined) allowedUpdate["googleDriveBackup.includeSpreadsheets"] = Boolean(g.includeSpreadsheets);
    }

    const updated = await FinanceSettings.findOneAndUpdate(
      { key: "default" },
      { $set: allowedUpdate },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json({ settings: updated, integrations: getIntegrationStatusSummary() });
  } catch (err: any) {
    console.error("POST /api/settings/finance error:", err);
    return NextResponse.json({ error: err?.message || "Failed to save finance settings" }, { status: 500 });
  }
}
