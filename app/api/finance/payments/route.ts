export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import * as XLSX from "xlsx";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Payment } from "@/models/Payment";
import { Invoice } from "@/models/Invoice";
import { Client } from "@/models/Client";
import { Contract } from "@/models/Contract";
import { Unit } from "@/models/Unit";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { recordPaymentAndLedger } from "@/lib/finance-engine";
import { sendFinanceNotice } from "@/lib/finance-notifications";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { searchParams } = req.nextUrl;
    const tab = searchParams.get("tab") || "all";
    const method = searchParams.get("method")?.trim() || "all";
    const clientId = searchParams.get("clientId")?.trim();
    const contractId = searchParams.get("contractId")?.trim();
    const search = searchParams.get("search")?.trim();

    const filter: any = {};
    if (clientId && mongoose.Types.ObjectId.isValid(clientId)) filter.clientId = clientId;
    if (contractId && mongoose.Types.ObjectId.isValid(contractId)) filter.contractId = contractId;

    if (tab === "received") {
      filter.status = "Completed";
      filter.direction = "inflow";
      filter.method = { $nin: ["FromCredit", "FromDeposit"] };
    } else if (tab === "from_credit") {
      filter.status = "Completed";
      filter.method = "FromCredit";
    } else if (tab === "from_deposit") {
      filter.status = "Completed";
      filter.method = "FromDeposit";
    } else if (tab === "refunded") {
      filter.status = "Completed";
      filter.direction = "refund";
    } else if (tab === "voided") {
      filter.status = "Voided";
    } else if (tab === "deposits") {
      filter.status = "Completed";
      filter.category = { $in: ["DepositTaken", "DepositRefund"] };
    }

    if (method !== "all") {
      if (filter.method) {
        filter.$and = [{ method: filter.method }, { method }];
        delete filter.method;
      } else {
        filter.method = method;
      }
    }

    const rawPayments = await Payment.find(filter)
      .populate({ path: "clientId", select: "name phone email", strictPopulate: false })
      .populate({ path: "invoiceId", select: "invoiceNumber totalAmount remainingAmount", strictPopulate: false })
      .populate({ path: "contractId", select: "contractNumber startDate endDate", strictPopulate: false })
      .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
      .sort({ paidAt: -1, createdAt: -1 })
      .lean();

    const q = search?.toLowerCase() || "";
    const payments = q
      ? (rawPayments as any[]).filter((p) => {
          const haystack = [
            p.receiptNumber,
            p.reference,
            p.notes,
            p.authorName,
            p.category,
            p.method,
            p.depositTo,
            p.clientId?.name,
            p.clientId?.phone,
            p.invoiceId?.invoiceNumber,
            p.unitId?.make,
            p.unitId?.model,
            p.unitId?.plate,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return haystack.includes(q);
        })
      : rawPayments;

    const exportFmt = searchParams.get("export")?.trim().toLowerCase();
    if (exportFmt === "xlsx" || exportFmt === "csv") {
      const exportRows = (payments as any[]).map((p) => ({
        "Receipt #": p.receiptNumber,
        Date: new Date(p.paidAt || p.createdAt).toLocaleDateString("en-GB"),
        Customer: p.clientId?.name || "Walk-in / Client",
        "Invoice #": p.invoiceId?.invoiceNumber || "",
        Vehicle: p.unitId ? `${p.unitId.make} ${p.unitId.model} (${p.unitId.plate})` : "",
        Direction: p.direction === "refund" ? "Refund" : "Inflow",
        Category: p.category,
        Method: p.method,
        Account: p.depositTo || "",
        Reference: p.reference || "",
        "Amount (AED)": Number(p.amount || 0),
        Status: p.status,
        "Recorded By": p.authorName || "",
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, "Payments");

      if (exportFmt === "xlsx") {
        const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="leon-payments-${new Date().toISOString().slice(0, 10)}.xlsx"`,
          },
        });
      }

      const csv = XLSX.utils.sheet_to_csv(ws);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="leon-payments-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    const completed = payments.filter((p: any) => p.status === "Completed");
    const summary = {
      count: payments.length,
      totalInflows: completed
        .filter((p: any) => p.direction === "inflow" && p.category !== "DepositTaken")
        .reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0),
      totalRefunds: completed
        .filter((p: any) => p.direction === "refund")
        .reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0),
      depositsCollected: completed
        .filter((p: any) => p.category === "DepositTaken")
        .reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0),
      depositsRefunded: completed
        .filter((p: any) => p.category === "DepositRefund")
        .reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0),
    };

    return NextResponse.json({ payments, summary });
  } catch (err: any) {
    console.error("GET /api/finance/payments error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load payments" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();
    const amount = Number(body.amount);
    if (!amount || isNaN(amount) || amount <= 0) {
      return NextResponse.json({ error: "Payment amount must be greater than 0." }, { status: 400 });
    }

    const invoiceDoc =
      body.invoiceId && mongoose.Types.ObjectId.isValid(body.invoiceId)
        ? ((await Invoice.findById(body.invoiceId).lean()) as any)
        : null;
    const contractId = body.contractId || (invoiceDoc?.contractId ? String(invoiceDoc.contractId) : undefined);
    const contractDoc =
      contractId && mongoose.Types.ObjectId.isValid(contractId)
        ? ((await Contract.findById(contractId).lean()) as any)
        : null;

    const clientId =
      body.clientId ||
      (invoiceDoc?.clientId ? String(invoiceDoc.clientId) : contractDoc?.clientId ? String(contractDoc.clientId) : undefined);
    const unitId =
      body.unitId ||
      (invoiceDoc?.unitId ? String(invoiceDoc.unitId) : contractDoc?.unitId ? String(contractDoc.unitId) : undefined);

    const [clientDoc, unitDoc] = await Promise.all([
      clientId && mongoose.Types.ObjectId.isValid(clientId)
        ? (Client.findById(clientId).select("name creditBalance").lean() as Promise<any>)
        : Promise.resolve(null),
      unitId && mongoose.Types.ObjectId.isValid(unitId)
        ? (Unit.findById(unitId).select("make model plate").lean() as Promise<any>)
        : Promise.resolve(null),
    ]);

    if (body.method === "FromCredit" && clientDoc && Number(clientDoc.creditBalance || 0) < amount) {
      return NextResponse.json(
        { error: `Insufficient customer credit balance (available: AED ${Number(clientDoc.creditBalance || 0).toLocaleString()}).` },
        { status: 400 }
      );
    }

    const payment = await recordPaymentAndLedger({
      direction: body.direction || (body.category === "DepositRefund" ? "refund" : "inflow"),
      category: body.category || "Rental",
      contractId,
      clientId,
      unitId,
      invoiceId: invoiceDoc ? String(invoiceDoc._id) : undefined,
      method: body.method || "Cash",
      depositTo: body.depositTo,
      reference: body.reference || "",
      amount,
      vatAmount: Number(body.vatAmount || 0),
      paidAt: body.paidAt ? new Date(body.paidAt) : new Date(),
      authorName: auth.user.name || "Admin",
      notes: body.notes || "",
      clientName: clientDoc?.name || invoiceDoc?.customerName || "Client",
      carModel: unitDoc ? `${unitDoc.make} ${unitDoc.model} (${unitDoc.plate})` : invoiceDoc?.vehicleLabel,
    });

    if (invoiceDoc && payment) {
      const updatedInv = (await Invoice.findById(invoiceDoc._id).lean()) as any;
      if (updatedInv && updatedInv.status === "Paid") {
        await TollAndFineTransaction.updateMany(
          { invoiceId: updatedInv._id, customerBillingStatus: "Invoiced" },
          { $set: { customerBillingStatus: "Paid" } }
        );
      }
      if (body.sendReceipt) {
        void sendFinanceNotice({
          invoiceId: String(invoiceDoc._id),
          kind: "receipt",
          receiptNumber: payment.receiptNumber,
          amountPaid: amount,
          sendEmail: true,
          sendWhatsApp: true,
        });
      }
    }

    return NextResponse.json({ payment }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/finance/payments error:", err);
    return NextResponse.json({ error: err?.message || "Failed to record payment" }, { status: 500 });
  }
}
