export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Supplier } from "@/models/Supplier";
import { Transaction } from "@/models/Transaction";
import { roundMoney } from "@/lib/finance-engine";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const search = req.nextUrl.searchParams.get("search")?.trim();
    const filter: any = {};
    if (search) {
      const escaped = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
      const rx = new RegExp(escaped, "i");
      filter.$or = [{ name: rx }, { trn: rx }, { phone: rx }, { category: rx }];
    }

    const [suppliers, spendAgg] = await Promise.all([
      Supplier.find(filter).sort({ name: 1 }).lean(),
      Transaction.aggregate([
        {
          $match: {
            type: "expense",
            accountingBucket: "OperatingExpense",
            status: { $ne: "voided" },
            supplierId: { $exists: true, $ne: null },
          },
        },
        {
          $group: {
            _id: "$supplierId",
            totalSpend: { $sum: "$amount" },
            totalVat: { $sum: { $ifNull: ["$vatAmount", 0] } },
            expenseCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const spendMap = new Map<string, any>(spendAgg.map((s: any) => [String(s._id), s]));
    const enriched = (suppliers as any[]).map((sup) => {
      const sp = spendMap.get(String(sup._id));
      return {
        ...sup,
        totalSpend: roundMoney(sp?.totalSpend || 0),
        totalVat: roundMoney(sp?.totalVat || 0),
        expenseCount: sp?.expenseCount || 0,
      };
    });

    return NextResponse.json({ suppliers: enriched });
  } catch (err: any) {
    console.error("GET /api/finance/suppliers error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load suppliers" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();
    const name = String(body.name || "").trim();
    if (!name) {
      return NextResponse.json({ error: "Supplier name is required." }, { status: 400 });
    }

    const supplier = await Supplier.create({
      name,
      category: body.category || "Maintenance & Garage",
      trn: String(body.trn || "").trim(),
      phone: String(body.phone || "").trim(),
      email: String(body.email || "").trim(),
      address: String(body.address || "").trim(),
      notes: String(body.notes || "").trim(),
      isActive: true,
    });

    return NextResponse.json({ supplier }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/finance/suppliers error:", err);
    return NextResponse.json({ error: err?.message || "Failed to create supplier" }, { status: 500 });
  }
}
