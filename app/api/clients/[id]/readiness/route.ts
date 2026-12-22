export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import connectDB from "@/lib/db";
import { Client } from "@/models/Client";
import { BlacklistEntry } from "@/models/BlacklistEntry";
import { Invoice } from "@/models/Invoice";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { evaluateClientReadiness } from "@/lib/client-readiness";

/**
 * Evaluates a customer's Ready-to-Rent status (Blacklist match, Document expiry, Unpaid Invoices & Tolls/Fines).
 * Accessible to both authenticated Admin and Driver sessions (needed during contract creation).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
    }

    const client = await Client.findById(id).lean();
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    const [activeBlacklistEntries, openInvoices, unpaidTolls] = await Promise.all([
      BlacklistEntry.find({ status: "Active" }).lean(),
      Invoice.find({
        clientId: id,
        remainingAmount: { $gt: 0 },
        status: { $nin: ["Cancelled", "WrittenOff", "Paid", "Overpaid"] },
      })
        .select("invoiceNumber remainingAmount status dueDate")
        .lean(),
      TollAndFineTransaction.find({
        clientId: id,
        customerBillingStatus: { $in: ["PendingReview", "Unmatched", "Invoiced"] },
      })
        .select("authority totalBilledAmount customerBillingStatus")
        .lean(),
    ]);

    const readiness = evaluateClientReadiness({
      client,
      activeBlacklistEntries,
      openInvoices,
      unpaidTolls,
    });

    return NextResponse.json({ readiness });
  } catch (err: any) {
    console.error("GET /api/clients/[id]/readiness error:", err);
    return NextResponse.json({ error: err?.message || "Failed to evaluate readiness" }, { status: 500 });
  }
}
