export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Payment } from "@/models/Payment";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";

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
      return NextResponse.json({ error: "Invalid payment ID" }, { status: 400 });
    }

    const [payment, settings] = await Promise.all([
      Payment.findById(id)
        .populate({ path: "clientId", select: "name phone email trn address", strictPopulate: false })
        .populate({ path: "invoiceId", select: "invoiceNumber totalAmount paidAmount remainingAmount status", strictPopulate: false })
        .populate({ path: "contractId", select: "contractNumber startDate endDate", strictPopulate: false })
        .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
        .lean(),
      getOrCreateFinanceSettings(),
    ]);

    if (!payment) {
      return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    }

    return NextResponse.json({ payment, settings });
  } catch (err: any) {
    console.error("GET /api/finance/payments/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load receipt" }, { status: 500 });
  }
}
