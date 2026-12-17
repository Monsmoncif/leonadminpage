export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { Contract } from "@/models/Contract";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid toll/fine ID" }, { status: 400 });
    }

    const body = await req.json();
    const doc = await TollAndFineTransaction.findById(id);
    if (!doc) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    if (body.contractId && mongoose.Types.ObjectId.isValid(body.contractId)) {
      const c = (await Contract.findById(body.contractId).select("unitId clientId").lean()) as any;
      if (c) {
        doc.contractId = c._id;
        if (c.unitId) doc.unitId = c.unitId;
        if (c.clientId) doc.clientId = c.clientId;
        if (doc.customerBillingStatus === "Unmatched") {
          doc.customerBillingStatus = "PendingReview";
        }
      }
    }

    if (body.customerBillingStatus) {
      doc.customerBillingStatus = body.customerBillingStatus;
    }
    if (body.authorityStatus) {
      doc.authorityStatus = body.authorityStatus;
    }
    if (body.isPostReturnNew !== undefined) {
      doc.isPostReturnNew = Boolean(body.isPostReturnNew);
    }
    if (body.notes !== undefined) {
      doc.notes = String(body.notes || "");
    }

    await doc.save();
    return NextResponse.json({ record: doc });
  } catch (err: any) {
    console.error("PATCH /api/tolls-fines/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to update record" }, { status: 500 });
  }
}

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
      return NextResponse.json({ error: "Invalid toll/fine ID" }, { status: 400 });
    }
    await TollAndFineTransaction.findByIdAndDelete(id);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("DELETE /api/tolls-fines/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to delete record" }, { status: 500 });
  }
}
