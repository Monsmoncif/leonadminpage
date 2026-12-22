export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import {
  BlacklistEntry,
  normalizeLookupPhone,
} from "@/models/BlacklistEntry";
import { Client } from "@/models/Client";
import { Invoice } from "@/models/Invoice";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { roundMoney } from "@/lib/finance-engine";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { searchParams } = req.nextUrl;
    const status = searchParams.get("status")?.trim() || "all";
    const search = searchParams.get("search")?.trim();

    const filter: any = {};
    if (status !== "all") filter.status = status;
    if (search) {
      const escaped = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
      const rx = new RegExp(escaped, "i");
      filter.$or = [
        { fullName: rx },
        { phone: rx },
        { idNumber: rx },
        { passportNumber: rx },
        { licenseNumber: rx },
        { reason: rx },
        { notes: rx },
      ];
    }

    const [entries, allActive] = await Promise.all([
      BlacklistEntry.find(filter)
        .populate({ path: "clientId", select: "name phone email status nationality", strictPopulate: false })
        .sort({ status: 1, createdAt: -1 })
        .lean(),
      BlacklistEntry.find({}).select("status severity amountOwed clientId").lean(),
    ]);

    const clientIdSet = new Set<string>();
    for (const e of entries as any[]) {
      const cid = String(e.clientId?._id || e.clientId || "");
      if (mongoose.Types.ObjectId.isValid(cid)) clientIdSet.add(cid);
    }
    for (const e of allActive as any[]) {
      const cid = String(e.clientId || "");
      if (mongoose.Types.ObjectId.isValid(cid)) clientIdSet.add(cid);
    }

    const uniqueClientIds = Array.from(clientIdSet);
    const owedByClient = new Map<string, { invoices: number; tolls: number; total: number }>();

    if (uniqueClientIds.length > 0) {
      const [openInvoices, pendingTolls] = await Promise.all([
        Invoice.find({
          clientId: { $in: uniqueClientIds },
          remainingAmount: { $gt: 0 },
          status: { $nin: ["Cancelled", "WrittenOff", "Paid", "Overpaid"] },
        })
          .select("clientId remainingAmount")
          .lean(),
        TollAndFineTransaction.find({
          clientId: { $in: uniqueClientIds },
          customerBillingStatus: { $in: ["PendingReview", "Unmatched"] },
        })
          .select("clientId totalBilledAmount")
          .lean(),
      ]);

      for (const inv of openInvoices as any[]) {
        const cid = String(inv.clientId || "");
        if (!cid) continue;
        const cur = owedByClient.get(cid) || { invoices: 0, tolls: 0, total: 0 };
        const amt = Number(inv.remainingAmount || 0);
        cur.invoices = roundMoney(cur.invoices + amt);
        cur.total = roundMoney(cur.total + amt);
        owedByClient.set(cid, cur);
      }

      for (const toll of pendingTolls as any[]) {
        const cid = String(toll.clientId || "");
        if (!cid) continue;
        const cur = owedByClient.get(cid) || { invoices: 0, tolls: 0, total: 0 };
        const amt = Number(toll.totalBilledAmount || 0);
        cur.tolls = roundMoney(cur.tolls + amt);
        cur.total = roundMoney(cur.total + amt);
        owedByClient.set(cid, cur);
      }
    }

    const resolveAmountOwed = (entry: any) => {
      const cid = String(entry.clientId?._id || entry.clientId || "");
      const live = cid ? owedByClient.get(cid) : undefined;
      if (live && live.total > 0) return live.total;
      return roundMoney(Number(entry.amountOwed || 0));
    };

    const enrichedEntries = (entries as any[]).map((e) => {
      const cid = String(e.clientId?._id || e.clientId || "");
      const live = cid ? owedByClient.get(cid) : undefined;
      return {
        ...e,
        amountOwed: resolveAmountOwed(e),
        autoOwedInvoices: live ? live.invoices : 0,
        autoOwedTolls: live ? live.tolls : 0,
      };
    });

    const stats = {
      activeCount: allActive.filter((e: any) => e.status === "Active").length,
      hardBlockCount: allActive.filter((e: any) => e.status === "Active" && e.severity === "HardBlock").length,
      totalOwed: roundMoney(
        allActive
          .filter((e: any) => e.status === "Active")
          .reduce((acc: number, e: any) => acc + resolveAmountOwed(e), 0)
      ),
      resolvedCount: allActive.filter((e: any) => e.status === "Resolved").length,
    };

    return NextResponse.json({ entries: enrichedEntries, stats });
  } catch (err: any) {
    console.error("GET /api/blacklist error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load blacklist" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();

    let clientDoc: any = null;
    if (body.clientId && mongoose.Types.ObjectId.isValid(body.clientId)) {
      clientDoc = await Client.findById(body.clientId).lean();
    }

    const fullName = String(body.fullName || clientDoc?.name || "").trim();
    if (!fullName) {
      return NextResponse.json({ error: "Customer name is required." }, { status: 400 });
    }

    const phone = String(body.phone || clientDoc?.phone || "").trim();
    const idNumber = String(body.idNumber || clientDoc?.idNumber || "").trim();
    const passportNumber = String(body.passportNumber || clientDoc?.passportNumber || "").trim();
    const licenseNumber = String(body.licenseNumber || clientDoc?.licenseNumber || "").trim();

    const entry = await BlacklistEntry.create({
      clientId: clientDoc?._id,
      fullName,
      phone,
      normalizedPhone: normalizeLookupPhone(phone),
      idNumber: idNumber === "N/A" ? "" : idNumber,
      passportNumber,
      licenseNumber: licenseNumber === "N/A" ? "" : licenseNumber,
      reason: body.reason || "Unpaid Balance",
      severity: body.severity === "Warning" ? "Warning" : "HardBlock",
      amountOwed: Math.max(0, Number(body.amountOwed || 0)),
      notes: String(body.notes || "").trim(),
      status: "Active",
      addedBy: auth.user.name || "Admin",
    });

    if (clientDoc?._id) {
      await Client.findByIdAndUpdate(clientDoc._id, { $set: { status: "Blacklisted" } });
    }

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/blacklist error:", err);
    return NextResponse.json({ error: err?.message || "Failed to add blacklist entry" }, { status: 500 });
  }
}
