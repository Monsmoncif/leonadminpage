export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Payment } from "@/models/Payment";
import { Transaction } from "@/models/Transaction";
import { Client } from "@/models/Client";
import { recalculateInvoicePaidAmount } from "@/lib/finance-engine";

export async function POST(
  req: NextRequest,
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

    const body = await req.json().catch(() => ({}));
    const payment = await Payment.findById(id);
    if (!payment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }
    if (payment.status === "Voided") {
      return NextResponse.json({ error: "Payment is already voided." }, { status: 400 });
    }

    payment.status = "Voided";
    payment.voidedAt = new Date();
    payment.voidReason = body.reason || `Voided by ${auth.user.name || "Admin"}`;
    await payment.save();

    await Transaction.updateMany(
      { paymentId: payment._id },
      { $set: { status: "voided" } }
    );

    if (payment.clientId && mongoose.Types.ObjectId.isValid(String(payment.clientId))) {
      if (payment.category === "CustomerCredit" && payment.direction === "inflow") {
        await Client.findByIdAndUpdate(payment.clientId, { $inc: { creditBalance: -payment.amount } });
      } else if (payment.method === "FromCredit" && payment.direction !== "refund") {
        await Client.findByIdAndUpdate(payment.clientId, { $inc: { creditBalance: payment.amount } });
      }
    }

    if (payment.invoiceId) {
      await recalculateInvoicePaidAmount(String(payment.invoiceId));
    }

    return NextResponse.json({ payment });
  } catch (err: any) {
    console.error("POST /api/finance/payments/[id]/void error:", err);
    return NextResponse.json({ error: err?.message || "Failed to void payment" }, { status: 500 });
  }
}
