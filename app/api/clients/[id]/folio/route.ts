export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Client } from "@/models/Client";
import { Invoice } from "@/models/Invoice";
import { Payment } from "@/models/Payment";
import { ClientPaymentMethod } from "@/models/ClientPaymentMethod";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { roundMoney } from "@/lib/finance-engine";

function evalExpiry(dateVal?: Date | string | null) {
  if (!dateVal) return "missing" as const;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return "missing" as const;
  const days = Math.floor((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (days < 0) return "expired" as const;
  if (days <= 30) return "expiring_soon" as const;
  return "valid" as const;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
    }

    const client = (await Client.findById(id).lean()) as any;
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    const [invoices, payments, paymentMethods, tollsAndFines] = await Promise.all([
      Invoice.find({ clientId: client._id })
        .populate({ path: "contractId", select: "contractNumber startDate endDate status", strictPopulate: false })
        .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
        .sort({ issuedAt: -1 })
        .lean(),
      Payment.find({ clientId: client._id, status: "Completed" })
        .populate({ path: "invoiceId", select: "invoiceNumber", strictPopulate: false })
        .populate({ path: "contractId", select: "contractNumber", strictPopulate: false })
        .sort({ paidAt: -1 })
        .lean(),
      ClientPaymentMethod.find({ clientId: client._id, status: { $ne: "Revoked" } })
        .sort({ createdAt: -1 })
        .lean(),
      TollAndFineTransaction.find({ clientId: client._id })
        .populate({ path: "contractId", select: "contractNumber", strictPopulate: false })
        .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
        .sort({ occurredAt: -1 })
        .lean(),
    ]);

    const activeInvoices = (invoices as any[]).filter((i) => !["Cancelled", "WrittenOff"].includes(i.status));
    const dueNow = roundMoney(activeInvoices.reduce((acc, i) => acc + Number(i.remainingAmount || 0), 0));
    const paidTotal = roundMoney(activeInvoices.reduce((acc, i) => acc + Number(i.paidAmount || 0), 0));

    let depositsTaken = 0;
    let depositsReturned = 0;
    for (const p of payments as any[]) {
      if (p.category === "DepositTaken") depositsTaken += Number(p.amount || 0);
      if (p.category === "DepositRefund" || p.method === "FromDeposit") depositsReturned += Number(p.amount || 0);
    }
    const depositsHeld = roundMoney(Math.max(0, depositsTaken - depositsReturned));
    const creditBalance = roundMoney(Number(client.creditBalance || 0));

    const idStatus = evalExpiry(client.idExpiry);
    const passportStatus = evalExpiry(client.passportExpiry);
    const licenseStatus = evalExpiry(client.licenseExpiry);
    const visaStatus = evalExpiry(client.visaExpiry);
    const activeCards = (paymentMethods as any[]).filter((m) => m.status === "Active" && m.authorizationSigned);

    const blockers: string[] = [];
    const warnings: string[] = [];

    if (client.status === "Blacklisted") blockers.push("Client is Blacklisted");
    if (idStatus === "expired") blockers.push("Emirates ID / National ID is expired");
    else if (idStatus === "expiring_soon") warnings.push("Emirates ID expires within 30 days");
    if (licenseStatus === "expired") blockers.push("Driving License is expired");
    else if (licenseStatus === "expiring_soon") warnings.push("Driving License expires within 30 days");
    if (passportStatus === "expired") warnings.push("Passport is expired");
    if (dueNow > 0) warnings.push(`Open unpaid balance: AED ${dueNow.toLocaleString()}`);
    if (activeCards.length === 0) warnings.push("No signed card authorization on file for auto-charges");

    return NextResponse.json({
      summary: {
        dueNow,
        paidTotal,
        depositsHeld,
        creditBalance,
        unbilledTollsCount: (tollsAndFines as any[]).filter((t) => t.customerBillingStatus === "PendingReview").length,
      },
      readyToRent: {
        status: blockers.length > 0 ? "Blocked" : warnings.length > 0 ? "Attention" : "Ready",
        blockers,
        warnings,
        docChecks: {
          idStatus,
          passportStatus,
          licenseStatus,
          visaStatus,
        },
        hasSignedCardAuth: activeCards.length > 0,
      },
      invoices,
      payments,
      paymentMethods,
      tollsAndFines,
    });
  } catch (err: any) {
    console.error("GET /api/clients/[id]/folio error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load client folio" }, { status: 500 });
  }
}
