export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Transaction } from "@/models/Transaction";
import { Unit } from "@/models/Unit";
import { Supplier } from "@/models/Supplier";
import { generateNextTransactionId, roundMoney } from "@/lib/finance-engine";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { searchParams } = req.nextUrl;
    const category = searchParams.get("category")?.trim();
    const unitId = searchParams.get("unitId")?.trim();
    const supplierId = searchParams.get("supplierId")?.trim();
    const account = searchParams.get("account")?.trim();
    const search = searchParams.get("search")?.trim();

    const filter: any = {
      type: "expense",
      accountingBucket: "OperatingExpense",
      status: { $ne: "voided" },
    };
    if (category && category !== "all") filter.category = category;
    if (unitId && mongoose.Types.ObjectId.isValid(unitId)) filter.unitId = unitId;
    if (supplierId && mongoose.Types.ObjectId.isValid(supplierId)) filter.supplierId = supplierId;
    if (account && account !== "all") filter.account = account;
    if (search) {
      const escaped = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
      const rx = new RegExp(escaped, "i");
      filter.$or = [
        { title: rx },
        { category: rx },
        { supplierName: rx },
        { carModel: rx },
        { reference: rx },
        { notes: rx },
      ];
    }

    const expenses = await Transaction.find(filter)
      .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
      .populate({ path: "supplierId", select: "name trn category", strictPopulate: false })
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const totalAmount = roundMoney(expenses.reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0));
    const totalVatInput = roundMoney(expenses.reduce((acc: number, e: any) => acc + Number(e.vatAmount || 0), 0));
    const cashboxTotal = roundMoney(
      expenses.filter((e: any) => e.account === "Cashbox").reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0)
    );
    const bankTotal = roundMoney(
      expenses.filter((e: any) => e.account === "BankAccount").reduce((acc: number, e: any) => acc + Number(e.amount || 0), 0)
    );

    return NextResponse.json({ expenses, totalAmount, totalVatInput, cashboxTotal, bankTotal });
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
    const [unitDoc, supplierDoc] = await Promise.all([
      body.unitId && mongoose.Types.ObjectId.isValid(body.unitId)
        ? (Unit.findById(body.unitId).select("make model plate").lean() as Promise<any>)
        : Promise.resolve(null),
      body.supplierId && mongoose.Types.ObjectId.isValid(body.supplierId)
        ? (Supplier.findById(body.supplierId).select("name trn").lean() as Promise<any>)
        : Promise.resolve(null),
    ]);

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
      supplierId: supplierDoc?._id,
      supplierName: supplierDoc?.name || String(body.supplierName || "").trim(),
      carModel: unitDoc ? `${unitDoc.make} ${unitDoc.model} (${unitDoc.plate})` : undefined,
      notes: body.notes || "",
    });

    return NextResponse.json({ expense }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/finance/expenses error:", err);
    return NextResponse.json({ error: err?.message || "Failed to record expense" }, { status: 500 });
  }
}
