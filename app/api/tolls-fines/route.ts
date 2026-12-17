export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { ingestTollAndFineRecords } from "@/lib/toll-fine-ingest";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { searchParams } = req.nextUrl;
    const category = searchParams.get("category")?.trim();
    const authority = searchParams.get("authority")?.trim();
    const status = searchParams.get("status")?.trim();
    const contractId = searchParams.get("contractId")?.trim();
    const clientId = searchParams.get("clientId")?.trim();
    const unitId = searchParams.get("unitId")?.trim();
    const search = searchParams.get("search")?.trim();
    const newOnly = searchParams.get("newOnly") === "true";

    const filter: any = {};
    if (category && category !== "all") filter.category = category;
    if (authority && authority !== "all") {
      if (authority === "OtherEmirates") {
        filter.authority = { $in: ["Abu Dhabi Police", "Sharjah Police", "Ajman Police", "Mawaqif"] };
      } else {
        filter.authority = authority;
      }
    }
    if (status && status !== "all") filter.customerBillingStatus = status;
    if (contractId && mongoose.Types.ObjectId.isValid(contractId)) filter.contractId = contractId;
    if (clientId && mongoose.Types.ObjectId.isValid(clientId)) filter.clientId = clientId;
    if (unitId && mongoose.Types.ObjectId.isValid(unitId)) filter.unitId = unitId;
    if (newOnly) filter.isPostReturnNew = true;

    if (search) {
      const escaped = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
      const rx = new RegExp(escaped, "i");
      filter.$or = [
        { plateNumber: rx },
        { externalRef: rx },
        { offenceTitle: rx },
        { locationOrGate: rx },
        { authority: rx },
      ];
    }

    const [items, allForCards] = await Promise.all([
      TollAndFineTransaction.find(filter)
        .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
        .populate({ path: "contractId", select: "contractNumber startDate endDate status deliveryStatus", strictPopulate: false })
        .populate({ path: "clientId", select: "name phone email", strictPopulate: false })
        .populate({ path: "invoiceId", select: "invoiceNumber status remainingAmount", strictPopulate: false })
        .sort({ occurredAt: -1, createdAt: -1 })
        .lean(),
      TollAndFineTransaction.find({})
        .select("authority category baseAmount knowledgeFee totalBilledAmount customerBillingStatus isPostReturnNew")
        .lean(),
    ]);

    const buildAuthorityStats = (matchFn: (t: any) => boolean) => {
      const matched = (allForCards as any[]).filter(matchFn);
      return {
        count: matched.length,
        amount: matched.reduce((acc, t) => acc + Number(t.totalBilledAmount || 0), 0),
        pendingCount: matched.filter((t) => ["PendingReview", "Unmatched", "Invoiced"].includes(t.customerBillingStatus)).length,
      };
    };

    const authorityCards = {
      rta: buildAuthorityStats((t) => t.authority === "RTA"),
      salik: buildAuthorityStats((t) => t.authority === "Salik"),
      darb: buildAuthorityStats((t) => t.authority === "Darb"),
      dubaiPolice: buildAuthorityStats((t) => t.authority === "Dubai Police"),
      parkin: buildAuthorityStats((t) => t.authority === "Parkin"),
      otherEmirates: buildAuthorityStats((t) =>
        ["Abu Dhabi Police", "Sharjah Police", "Ajman Police", "Mawaqif"].includes(t.authority)
      ),
      postReturnNewCount: (allForCards as any[]).filter(
        (t) => t.isPostReturnNew && t.customerBillingStatus === "PendingReview"
      ).length,
      unmatchedCount: (allForCards as any[]).filter((t) => t.customerBillingStatus === "Unmatched").length,
    };

    return NextResponse.json({ items, authorityCards });
  } catch (err: any) {
    console.error("GET /api/tolls-fines error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load tolls and fines" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();

    if (!body.plateNumber || body.baseAmount === undefined) {
      return NextResponse.json({ error: "plateNumber and baseAmount are required." }, { status: 400 });
    }

    const authority = body.authority || "RTA";
    const externalRef =
      String(body.externalRef || "").trim() ||
      `${authority.replace(/\s+/g, "").toUpperCase()}-${Date.now()}`;

    const result = await ingestTollAndFineRecords([
      {
        authority,
        category: body.category || (authority === "Salik" || authority === "Darb" ? "Toll" : authority === "Parkin" ? "Parking" : "Fine"),
        externalRef,
        plateNumber: body.plateNumber,
        occurredAt: body.occurredAt || new Date(),
        locationOrGate: body.locationOrGate || "",
        offenceTitle: body.offenceTitle || "",
        baseAmount: Number(body.baseAmount || 0),
        knowledgeFee: Number(body.knowledgeFee || 0),
        authorityStatus: body.authorityStatus || "Unpaid",
        notes: body.notes || "",
      },
    ]);

    if (result.skippedDuplicates > 0 && result.inserted === 0) {
      return NextResponse.json({ error: "A record with this Authority & Reference already exists." }, { status: 409 });
    }

    return NextResponse.json({ record: result.records[0], summary: result }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/tolls-fines error:", err);
    return NextResponse.json({ error: err?.message || "Failed to create toll/fine record" }, { status: 500 });
  }
}
