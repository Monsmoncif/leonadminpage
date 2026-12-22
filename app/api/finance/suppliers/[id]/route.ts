export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Supplier } from "@/models/Supplier";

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
      return NextResponse.json({ error: "Invalid supplier ID" }, { status: 400 });
    }

    const body = await req.json();
    const allowed: any = {};
    for (const k of ["name", "category", "trn", "phone", "email", "address", "notes", "isActive"]) {
      if (body[k] !== undefined) allowed[k] = body[k];
    }

    const supplier = await Supplier.findByIdAndUpdate(id, { $set: allowed }, { new: true }).lean();
    if (!supplier) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    return NextResponse.json({ supplier });
  } catch (err: any) {
    console.error("PATCH /api/finance/suppliers/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to update supplier" }, { status: 500 });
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
      return NextResponse.json({ error: "Invalid supplier ID" }, { status: 400 });
    }
    const deleted = await Supplier.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("DELETE /api/finance/suppliers/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to delete supplier" }, { status: 500 });
  }
}
