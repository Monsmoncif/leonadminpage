export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Transaction } from "@/models/Transaction";
import { generateNextTransactionId, roundMoney } from "@/lib/finance-engine";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { searchParams } = req.nextUrl;
    const accountFilter = searchParams.get("account")?.trim() || "all";
    const bucketFilter = searchParams.get("bucket")?.trim() || "all";
    const search = searchParams.get("search")?.trim();

    const allActive = await Transaction.find({ status: { $ne: "voided" } })
      .sort({ date: -1, createdAt: -1 })
      .lean();

    const calcAccount = (accName: "Cashbox" | "BankAccount") => {
      const rows = (allActive as any[]).filter((t) => (t.account || "Cashbox") === accName);
      const totalIn = roundMoney(
        rows.filter((t) => t.type === "income").reduce((a, t) => a + Number(t.amount || 0), 0)
      );
      const totalOut = roundMoney(
        rows.filter((t) => t.type === "expense").reduce((a, t) => a + Number(t.amount || 0), 0)
      );
      return {
        totalIn,
        totalOut,
        balance: roundMoney(totalIn - totalOut),
        count: rows.length,
      };
    };

    const cashbox = calcAccount("Cashbox");
    const bankAccount = calcAccount("BankAccount");

    const q = (search || "").toLowerCase();
    const transactions = (allActive as any[]).filter((t) => {
      if (accountFilter !== "all" && (t.account || "Cashbox") !== accountFilter) return false;
      if (bucketFilter !== "all" && t.accountingBucket !== bucketFilter) return false;
      if (q) {
        const hay = `${t.transactionId} ${t.title} ${t.category} ${t.reference || ""} ${t.clientName || ""} ${t.supplierName || ""} ${t.carModel || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return NextResponse.json({
      cashbox,
      bankAccount,
      combinedBalance: roundMoney(cashbox.balance + bankAccount.balance),
      transactions,
    });
  } catch (err: any) {
    console.error("GET /api/finance/accounts error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load accounts" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();
    const action = String(body.action || "transfer");
    const amount = roundMoney(Number(body.amount || 0));
    if (amount <= 0) {
      return NextResponse.json({ error: "Amount must be greater than zero." }, { status: 400 });
    }

    const txnDate = body.date ? new Date(body.date) : new Date();
    const ref = String(body.reference || "").trim();
    const notes = String(body.notes || "").trim();

    if (action === "transfer") {
      const fromAccount: "Cashbox" | "BankAccount" =
        body.fromAccount === "BankAccount" ? "BankAccount" : "Cashbox";
      const toAccount: "Cashbox" | "BankAccount" =
        fromAccount === "Cashbox" ? "BankAccount" : "Cashbox";

      const outId = await generateNextTransactionId();
      const inId = await generateNextTransactionId();
      const label =
        fromAccount === "Cashbox"
          ? "Cash Deposit to Bank Account"
          : "Cash Withdrawal from Bank to Cashbox";

      const [outTxn, inTxn] = await Promise.all([
        Transaction.create({
          transactionId: outId,
          type: "expense",
          title: label,
          category: "InternalTransfer",
          amount,
          vatAmount: 0,
          status: "completed",
          date: txnDate,
          account: fromAccount,
          accountingBucket: "InternalTransfer",
          paymentMethod: "BankTransfer",
          reference: ref || `${outId}->${inId}`,
          systemGenerated: false,
          notes,
        }),
        Transaction.create({
          transactionId: inId,
          type: "income",
          title: label,
          category: "InternalTransfer",
          amount,
          vatAmount: 0,
          status: "completed",
          date: txnDate,
          account: toAccount,
          accountingBucket: "InternalTransfer",
          paymentMethod: "BankTransfer",
          reference: ref || `${outId}->${inId}`,
          systemGenerated: false,
          notes,
        }),
      ]);

      return NextResponse.json({ success: true, outTxn, inTxn }, { status: 201 });
    }

    // Manual opening balance / adjustment entry
    const targetAccount: "Cashbox" | "BankAccount" =
      body.account === "BankAccount" ? "BankAccount" : "Cashbox";
    const entryType: "income" | "expense" = body.type === "expense" ? "expense" : "income";
    const txnId = await generateNextTransactionId();
    const txn = await Transaction.create({
      transactionId: txnId,
      type: entryType,
      title: String(body.title || (entryType === "income" ? "Manual Account Inflow" : "Manual Account Outflow")).trim(),
      category: body.category || "Adjustment",
      amount,
      vatAmount: 0,
      status: "completed",
      date: txnDate,
      account: targetAccount,
      accountingBucket: entryType === "income" ? "RentalIncome" : "OperatingExpense",
      paymentMethod: targetAccount === "BankAccount" ? "BankTransfer" : "Cash",
      reference: ref || txnId,
      systemGenerated: false,
      notes,
    });

    return NextResponse.json({ success: true, transaction: txn }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/finance/accounts error:", err);
    return NextResponse.json({ error: err?.message || "Failed to record account movement" }, { status: 500 });
  }
}
