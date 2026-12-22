export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Unit } from "@/models/Unit";
import { Client } from "@/models/Client";
import { Contract } from "@/models/Contract";
import { Invoice } from "@/models/Invoice";
import { BlacklistEntry } from "@/models/BlacklistEntry";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    const q = (req.nextUrl.searchParams.get("q") || "").trim();
    if (q.length < 2) {
      return NextResponse.json({ units: [], clients: [], contracts: [], invoices: [], blacklist: [] });
    }

    await connectDB();
    const escaped = q.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
    const rx = new RegExp(escaped, "i");
    const numQuery = /^\d+$/.test(q) ? Number(q) : null;

    const [units, clients, contracts, invoices, blacklist] = await Promise.all([
      Unit.find({
        $or: [{ make: rx }, { model: rx }, { plate: rx }, { color: rx }, { vin: rx }],
      })
        .select("_id make model year plate status dailyRate")
        .limit(6)
        .lean(),
      Client.find({
        $or: [{ name: rx }, { companyName: rx }, { phone: rx }, { idNumber: rx }, { passportNumber: rx }, { email: rx }],
      })
        .select("_id name companyName phone status clientType")
        .limit(6)
        .lean(),
      Contract.find({
        $or: [
          ...(numQuery !== null ? [{ contractNumber: numQuery }] : []),
          { personalizedPersonName: rx },
          { pickupLocation: rx },
        ],
      })
        .select("_id contractNumber status startDate endDate clientId unitId totalAmount")
        .populate({ path: "clientId", select: "name", strictPopulate: false })
        .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      Invoice.find({
        $or: [{ invoiceNumber: rx }, { customerName: rx }, { vehicleLabel: rx }],
      })
        .select("_id invoiceNumber customerName vehicleLabel status totalAmount remainingAmount")
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      BlacklistEntry.find({
        status: "Active",
        $or: [{ fullName: rx }, { phone: rx }, { idNumber: rx }, { passportNumber: rx }],
      })
        .select("_id fullName reason severity amountOwed")
        .limit(4)
        .lean(),
    ]);

    return NextResponse.json({ units, clients, contracts, invoices, blacklist });
  } catch (err: any) {
    console.error("GET /api/search error:", err);
    return NextResponse.json({ error: err?.message || "Search failed" }, { status: 500 });
  }
}
