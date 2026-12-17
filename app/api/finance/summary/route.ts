export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Invoice } from "@/models/Invoice";
import { Payment } from "@/models/Payment";
import { Transaction } from "@/models/Transaction";
import { Client } from "@/models/Client";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { roundMoney } from "@/lib/finance-engine";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();

    const format = req.nextUrl.searchParams.get("export");
    const periodDays = Math.max(1, Number(req.nextUrl.searchParams.get("days") || 30));
    const sinceDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000);

    const [payments, invoices, expenseTxns, recentTransactions, clients, tolls] = await Promise.all([
      Payment.find({ status: "Completed" }).sort({ paidAt: -1 }).lean(),
      Invoice.find({ status: { $nin: ["Cancelled", "WrittenOff"] } }).lean(),
      Transaction.find({ type: "expense", accountingBucket: "OperatingExpense", status: { $ne: "voided" } }).lean(),
      Transaction.find({ status: { $ne: "voided" } }).sort({ date: -1 }).limit(60).lean(),
      Client.find({ creditBalance: { $gt: 0 } }).select("name creditBalance").lean(),
      TollAndFineTransaction.find({}).lean(),
    ]);

    let cashboxBalance = 0;
    let bankAccountBalance = 0;
    let depositsTaken = 0;
    let depositsRefunded = 0;
    let rentalIncomeCollected = 0;
    let periodIncome = 0;
    let totalExpenses = 0;
    let periodExpenses = 0;
    let vatInput = 0;

    for (const p of payments as any[]) {
      const amt = Number(p.amount || 0);
      const isInternalOffset = p.method === "FromDeposit" || p.method === "FromCredit";
      const isPeriod = new Date(p.paidAt || p.createdAt) >= sinceDate;

      if (!isInternalOffset) {
        const signed = p.direction === "refund" ? -amt : amt;
        if (p.depositTo === "BankAccount") bankAccountBalance += signed;
        else cashboxBalance += signed;
      }

      if (p.category === "DepositTaken") depositsTaken += amt;
      else if (p.category === "DepositRefund" || p.method === "FromDeposit") depositsRefunded += amt;
      else if (p.direction === "inflow") {
        rentalIncomeCollected += amt;
        if (isPeriod) periodIncome += amt;
      }
    }

    for (const t of expenseTxns as any[]) {
      const amt = Number(t.amount || 0);
      const signedAccount = -amt;
      if (t.account === "BankAccount") bankAccountBalance += signedAccount;
      else cashboxBalance += signedAccount;

      totalExpenses += amt;
      if (new Date(t.date || t.createdAt) >= sinceDate) periodExpenses += amt;
      vatInput += Number(t.vatAmount || 0);
    }

    const depositsHeldLiability = roundMoney(Math.max(0, depositsTaken - depositsRefunded));
    const customerCreditLiability = roundMoney(
      (clients as any[]).reduce((acc, c) => acc + Number(c.creditBalance || 0), 0)
    );

    const aging = { current: 0, "0-30": 0, "31-60": 0, "61-90": 0, "90+": 0 };
    let totalOutstandingReceivables = 0;
    let vatOutput = 0;
    const declinedQueue: any[] = [];

    const nowMs = Date.now();
    for (const inv of invoices as any[]) {
      vatOutput += Number(inv.vatTotal || 0);
      const rem = Number(inv.remainingAmount || 0);
      if (rem > 0) {
        totalOutstandingReceivables += rem;
        const overdueDays = Math.floor((nowMs - new Date(inv.dueDate || inv.issuedAt).getTime()) / (1000 * 60 * 60 * 24));
        if (overdueDays <= 0) aging.current += rem;
        else if (overdueDays <= 30) aging["0-30"] += rem;
        else if (overdueDays <= 60) aging["31-60"] += rem;
        else if (overdueDays <= 90) aging["61-90"] += rem;
        else aging["90+"] += rem;
      }
      if (inv.autoChargeStatus === "Declined" || inv.autoChargeStatus === "ManualReview" || inv.autoChargeStatus === "Disputed") {
        declinedQueue.push({
          _id: inv._id,
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customerName,
          vehicleLabel: inv.vehicleLabel,
          remainingAmount: inv.remainingAmount,
          autoChargeStatus: inv.autoChargeStatus,
          autoChargeError: inv.autoChargeError,
          paymentLinkUrl: inv.paymentLinkUrl,
          lastAutoChargeAttemptAt: inv.lastAutoChargeAttemptAt,
        });
      }
    }

    const tolSummary = {
      pendingRecoveryAmount: (tolls as any[])
        .filter((t) => ["PendingReview", "Unmatched", "Invoiced"].includes(t.customerBillingStatus))
        .reduce((acc, t) => acc + Number(t.totalBilledAmount || 0), 0),
      pendingRecoveryCount: (tolls as any[]).filter((t) =>
        ["PendingReview", "Unmatched", "Invoiced"].includes(t.customerBillingStatus)
      ).length,
      postReturnNewCount: (tolls as any[]).filter((t) => t.isPostReturnNew && t.customerBillingStatus === "PendingReview").length,
    };

    const vatOutputRounded = roundMoney(vatOutput);
    const vatInputRounded = roundMoney(vatInput);
    const vatNetPayable = roundMoney(Math.max(0, vatOutputRounded - vatInputRounded));

    if (format === "csv" || format === "quickbooks") {
      const allTxnsForExport = await Transaction.find({ status: { $ne: "voided" } }).sort({ date: -1 }).lean();
      const header = "Date,Reference,Type,Account,AccountingBucket,ClientOrTitle,Method,GrossAmountAED,VATAmountAED,Status";
      const rows = (allTxnsForExport as any[]).map((t) =>
        [
          new Date(t.date || t.createdAt).toISOString().slice(0, 10),
          `"${String(t.reference || t.transactionId || "").replace(/"/g, '""')}"`,
          t.type,
          t.account || "Cashbox",
          t.accountingBucket || "RentalIncome",
          `"${String(t.clientName || t.title || "").replace(/"/g, '""')}"`,
          t.paymentMethod || "Cash",
          Number(t.amount || 0).toFixed(2),
          Number(t.vatAmount || 0).toFixed(2),
          t.status,
        ].join(",")
      );
      const csv = [header, ...rows].join("\n");
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="leon-finance-ledger-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    return NextResponse.json({
      accounts: {
        cashboxBalance: roundMoney(cashboxBalance),
        bankAccountBalance: roundMoney(bankAccountBalance),
        totalLiquidity: roundMoney(cashboxBalance + bankAccountBalance),
      },
      liabilities: {
        depositsHeld: depositsHeldLiability,
        depositsTaken: roundMoney(depositsTaken),
        depositsRefunded: roundMoney(depositsRefunded),
        customerCredit: customerCreditLiability,
      },
      profitLoss: {
        rentalIncomeCollected: roundMoney(rentalIncomeCollected),
        periodIncome: roundMoney(periodIncome),
        totalExpenses: roundMoney(totalExpenses),
        periodExpenses: roundMoney(periodExpenses),
        netProfit: roundMoney(rentalIncomeCollected - totalExpenses),
        periodNetProfit: roundMoney(periodIncome - periodExpenses),
      },
      vatControl: {
        vatRate: 5,
        vatOutput: vatOutputRounded,
        vatInput: vatInputRounded,
        vatNetPayable,
      },
      receivables: {
        totalOutstanding: roundMoney(totalOutstandingReceivables),
        aging: {
          current: roundMoney(aging.current),
          "0-30": roundMoney(aging["0-30"]),
          "31-60": roundMoney(aging["31-60"]),
          "61-90": roundMoney(aging["61-90"]),
          "90+": roundMoney(aging["90+"]),
        },
      },
      tollsAndFines: tolSummary,
      declinedQueue,
      recentTransactions,
    });
  } catch (err: any) {
    console.error("GET /api/finance/summary error:", err);
    return NextResponse.json({ error: err?.message || "Failed to compute finance summary" }, { status: 500 });
  }
}
