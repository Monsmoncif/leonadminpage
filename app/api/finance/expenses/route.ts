export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Transaction } from "@/models/Transaction";
import { Unit } from "@/models/Unit";
import { generateNextTransactionId, roundMoney } from "@/lib/finance-engine";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const category = req.nextUrl.searchParams.get("category")?.trim();
    const filter: any = {
      type: "expense",
      accountingBucket: "OperatingExpense",
      status: { $ne: "voided" },
    };
    if (category && category !== "all") filter.category = category;

    const expenses = await Transaction.find(filter)
      .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const totalAmount = roundMoney(expenses.reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0));
    const totalVatInput = roundMoney(expenses.reduce((acc: number, e: any) => acc + Number(e.vatAmount || 0), 0));

    return NextResponse.json({ expenses, totalAmount, totalVatInput });
  } catch (err: any) {
    console.error("GET /api/finance/expenses error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load expenses" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();
    const amount = roundMoney(Number(body.amount || 0));
    if (amount <= 0) {
      return NextResponse.json({ error: "Expense amount must be positive." }, { status: 400 });
    }

    const vatAmount = roundMoney(Number(body.vatAmount || 0));
    const unitDoc =
      body.unitId && mongoose.Types.ObjectId.isValid(body.unitId)
        ? ((await Unit.findById(body.unitId).select("make model plate").lean()) as any)
        : null;

    const transactionId = await generateNextTransactionId();
    const account = body.account === "BankAccount" ? "BankAccount" : "Cashbox";

    const expense = await Transaction.create({
      transactionId,
      type: "expense",
      title: body.title || `${body.category || "Operating Expense"}${unitDoc ? ` — ${unitDoc.plate}` : ""}`,
      category: body.category || "Maintenance",
      amount,
      vatAmount,
      status: "completed",
      date: body.date ? new Date(body.date) : new Date(),
      account,
      accountingBucket: "OperatingExpense",
      paymentMethod: account === "BankAccount" ? body.paymentMethod || "BankTransfer" : "Cash",
      reference: body.reference || transactionId,
      systemGenerated: false,
      unitId: unitDoc?._id,
      carModel: unitDoc ? `${unitDoc.make} ${unitDoc.model} (${unitDoc.plate})` : undefined,
      notes: body.notes || "",
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/finance/expenses error:", err);
    return NextResponse.json({ error: err?.message || "Failed to record expense" }, { status: 500 });
  }
}
