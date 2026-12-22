export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Transaction } from "@/models/Transaction";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid expense ID" }, { status: 400 });
    }

    const txn = await Transaction.findById(id);
    if (!txn) {
      return NextResponse.json({ error: "Expense not found" }, { status: 404 });
    }
    if (txn.systemGenerated) {
      return NextResponse.json(
        { error: "System-generated payment ledger entries cannot be deleted here. Void the payment instead." },
        { status: 400 }
      );
    }

    txn.status = "voided";
    await txn.save();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("DELETE /api/finance/expenses/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to void expense" }, { status: 500 });
  }
}
