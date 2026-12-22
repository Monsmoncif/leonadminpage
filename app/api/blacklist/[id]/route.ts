export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { BlacklistEntry, normalizeLookupPhone } from "@/models/BlacklistEntry";
import { Client } from "@/models/Client";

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
      return NextResponse.json({ error: "Invalid blacklist ID" }, { status: 400 });
    }

    const body = await req.json();
    const entry = await BlacklistEntry.findById(id);
    if (!entry) {
      return NextResponse.json({ error: "Blacklist record not found" }, { status: 404 });
    }

    if (body.status === "Resolved") {
      entry.status = "Resolved";
      entry.resolvedAt = new Date();
      entry.resolvedBy = auth.user.name || "Admin";
      if (body.resolvedNote !== undefined) entry.resolvedNote = String(body.resolvedNote);
    } else if (body.status === "Active") {
      entry.status = "Active";
      entry.resolvedAt = undefined;
      entry.resolvedBy = undefined;
    }

    if (body.reason !== undefined) entry.reason = body.reason;
    if (body.severity !== undefined) entry.severity = body.severity;
    if (body.amountOwed !== undefined) entry.amountOwed = Math.max(0, Number(body.amountOwed || 0));
    if (body.notes !== undefined) entry.notes = String(body.notes);
    if (body.phone !== undefined) {
      entry.phone = String(body.phone);
      entry.normalizedPhone = normalizeLookupPhone(entry.phone);
    }

    await entry.save();

    // Keep linked Client.status in sync
    if (entry.clientId) {
      const otherActive = await BlacklistEntry.countDocuments({
        clientId: entry.clientId,
        status: "Active",
      });
      await Client.findByIdAndUpdate(entry.clientId, {
        $set: { status: otherActive > 0 ? "Blacklisted" : "Active" },
      });
    }

    return NextResponse.json({ entry });
  } catch (err: any) {
    console.error("PATCH /api/blacklist/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to update blacklist record" }, { status: 500 });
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
      return NextResponse.json({ error: "Invalid blacklist ID" }, { status: 400 });
    }

    const entry = await BlacklistEntry.findByIdAndDelete(id);
    if (!entry) {
      return NextResponse.json({ error: "Blacklist record not found" }, { status: 404 });
    }

    if (entry.clientId) {
      const otherActive = await BlacklistEntry.countDocuments({
        clientId: entry.clientId,
        status: "Active",
      });
      if (otherActive === 0) {
        await Client.findByIdAndUpdate(entry.clientId, { $set: { status: "Active" } });
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("DELETE /api/blacklist/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to delete blacklist record" }, { status: 500 });
  }
}
