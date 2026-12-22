export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Unit } from "@/models/Unit";
import { Contract } from "@/models/Contract";
import { Transaction } from "@/models/Transaction";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { roundMoney } from "@/lib/finance-engine";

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
      return NextResponse.json({ error: "Invalid unit ID" }, { status: 400 });
    }

    const unit = await Unit.findById(id).select("_id make model year plate dailyRate").lean();
    if (!unit) {
      return NextResponse.json({ error: "Unit not found" }, { status: 404 });
    }

    const [contracts, expenses, tolls] = await Promise.all([
      Contract.find({
        unitId: id,
        status: { $in: ["Active", "Completed"] },
        contractType: { $ne: "Personalized" },
      })
        .select("totalAmount damageCharge totalDays startDate endDate status")
        .lean(),
      Transaction.find({
        unitId: id,
        type: "expense",
        accountingBucket: "OperatingExpense",
        status: { $ne: "voided" },
      })
        .populate({ path: "supplierId", select: "name", strictPopulate: false })
        .sort({ date: -1 })
        .lean(),
      TollAndFineTransaction.find({ unitId: id })
        .select("totalBilledAmount baseAmount knowledgeFee customerBillingStatus")
        .lean(),
    ]);

    const totalRevenue = roundMoney(
      (contracts as any[]).reduce(
        (acc, c) => acc + Math.max(0, Number(c.totalAmount || 0) - Number(c.damageCharge || 0)),
        0
      )
    );
    const totalRentalDays = (contracts as any[]).reduce((acc, c) => acc + Math.max(1, Number(c.totalDays || 1)), 0);

    const operatingExpenses = roundMoney(
      (expenses as any[]).reduce((acc, e) => acc + Number(e.amount || 0), 0)
    );
    const inputVatTotal = roundMoney(
      (expenses as any[]).reduce((acc, e) => acc + Number(e.vatAmount || 0), 0)
    );

    const companyAbsorbedFines = roundMoney(
      (tolls as any[])
        .filter((t) => t.customerBillingStatus === "CompanyExpense")
        .reduce((acc, t) => acc + Number(t.baseAmount || 0) + Number(t.knowledgeFee || 0), 0)
    );
    const recoveredTolls = roundMoney(
      (tolls as any[])
        .filter((t) => t.customerBillingStatus === "Paid")
        .reduce((acc, t) => acc + Number(t.totalBilledAmount || 0), 0)
    );

    const totalCosts = roundMoney(operatingExpenses + companyAbsorbedFines);
    const netProfit = roundMoney(totalRevenue - totalCosts);
    const profitMarginPct = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;
    const avgRevenuePerDay = totalRentalDays > 0 ? roundMoney(totalRevenue / totalRentalDays) : 0;

    // Group expenses by category
    const catMap = new Map<string, number>();
    for (const ex of expenses as any[]) {
      const cat = ex.category || "Other";
      catMap.set(cat, roundMoney((catMap.get(cat) || 0) + Number(ex.amount || 0)));
    }
    if (companyAbsorbedFines > 0) {
      catMap.set("Company Fines/Tolls", companyAbsorbedFines);
    }

    const expensesByCategory = Array.from(catMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    return NextResponse.json({
      unit,
      pnl: {
        contractsCount: contracts.length,
        totalRentalDays,
        totalRevenue,
        operatingExpenses,
        companyAbsorbedFines,
        recoveredTolls,
        totalCosts,
        inputVatTotal,
        netProfit,
        profitMarginPct,
        avgRevenuePerDay,
        expensesByCategory,
        recentExpenses: (expenses as any[]).slice(0, 8),
      },
    });
  } catch (err: any) {
    console.error("GET /api/units/[id]/pnl error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load vehicle P&L" }, { status: 500 });
  }
}
