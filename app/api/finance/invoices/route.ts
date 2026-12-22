export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import * as XLSX from "xlsx";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Invoice } from "@/models/Invoice";
import { Contract } from "@/models/Contract";
import { Client } from "@/models/Client";
import { Unit } from "@/models/Unit";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import {
  generateNextInvoiceNumber,
  normalizeInvoiceLines,
  ensurePaymentLinkToken,
} from "@/lib/finance-engine";
import { sendFinanceNotice } from "@/lib/finance-notifications";

function computeAgingBucket(dueDate: Date | string, status: string, remainingAmount: number) {
  if (remainingAmount <= 0 || ["Paid", "Overpaid", "Cancelled", "WrittenOff"].includes(status)) {
    return "settled";
  }
  const diffDays = Math.floor((Date.now() - new Date(dueDate).getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "current";
  if (diffDays <= 30) return "0-30";
  if (diffDays <= 60) return "31-60";
  if (diffDays <= 90) return "61-90";
  return "90+";
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { searchParams } = req.nextUrl;
    const status = searchParams.get("status")?.trim();
    const type = searchParams.get("type")?.trim();
    const aging = searchParams.get("aging")?.trim();
    const search = searchParams.get("search")?.trim();
    const clientId = searchParams.get("clientId")?.trim();
    const contractId = searchParams.get("contractId")?.trim();
    const hasOpenBalance = searchParams.get("openOnly") === "true";

    const filter: any = {};
    if (status && status !== "all") filter.status = status;
    if (type && type !== "all") filter.invoiceType = type;
    if (clientId && mongoose.Types.ObjectId.isValid(clientId)) filter.clientId = clientId;
    if (contractId && mongoose.Types.ObjectId.isValid(contractId)) filter.contractId = contractId;
    if (hasOpenBalance) filter.remainingAmount = { $gt: 0 };

    if (search) {
      const escaped = search.replace(/[-\/\\^$*+?.()|[\]{}]/g, "\\$&");
      const rx = new RegExp(escaped, "i");
      filter.$or = [
        { invoiceNumber: rx },
        { customerName: rx },
        { vehicleLabel: rx },
        { notes: rx },
      ];
    }

    const rawInvoices = await Invoice.find(filter)
      .populate({ path: "contractId", select: "contractNumber status startDate endDate", strictPopulate: false })
      .populate({ path: "clientId", select: "name phone email trn creditBalance", strictPopulate: false })
      .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
      .sort({ issuedAt: -1, createdAt: -1 })
      .lean();

    const allWithAging = rawInvoices.map((inv: any) => {
      const rem = Number(inv.remainingAmount || 0);
      const bucket = computeAgingBucket(inv.dueDate || inv.issuedAt, inv.status, rem);
      const dueTs = new Date(inv.dueDate || inv.issuedAt).getTime();
      const daysOverdue =
        rem > 0 && !["Paid", "Overpaid", "Cancelled", "WrittenOff"].includes(inv.status)
          ? Math.max(0, Math.floor((Date.now() - dueTs) / (1000 * 60 * 60 * 24)))
          : 0;
      return { ...inv, agingBucket: bucket, daysOverdue };
    });

    const calcBucket = (bucketName: string) => {
      const list = allWithAging.filter((i: any) => i.agingBucket === bucketName);
      return {
        count: list.length,
        amount: Math.round(list.reduce((a: number, i: any) => a + Number(i.remainingAmount || 0), 0) * 100) / 100,
      };
    };

    const agingSummary = {
      current: calcBucket("current"),
      d0_30: calcBucket("0-30"),
      d31_60: calcBucket("31-60"),
      d61_90: calcBucket("61-90"),
      d90_plus: calcBucket("90+"),
    };

    const invoicesWithAging = allWithAging.filter((inv: any) =>
      !aging || aging === "all" ? true : inv.agingBucket === aging
    );

    const exportFmt = searchParams.get("export")?.trim().toLowerCase();
    if (exportFmt === "xlsx" || exportFmt === "csv") {
      const exportRows = invoicesWithAging.map((inv: any) => ({
        "Invoice #": inv.invoiceNumber,
        Type: inv.invoiceType,
        "Issued Date": new Date(inv.issuedAt).toLocaleDateString("en-GB"),
        "Due Date": new Date(inv.dueDate || inv.issuedAt).toLocaleDateString("en-GB"),
        "Follow-Up Date": inv.followUpDate ? new Date(inv.followUpDate).toLocaleDateString("en-GB") : "",
        Customer: inv.customerName,
        Vehicle: inv.vehicleLabel || "",
        "Subtotal Excl. VAT (AED)": Number(inv.subtotalExclVat || 0),
        "VAT 5% (AED)": Number(inv.vatTotal || 0),
        "Total (AED)": Number(inv.totalAmount || 0),
        "Paid (AED)": Number(inv.paidAmount || 0),
        "Remaining (AED)": Number(inv.remainingAmount || 0),
        Status: inv.status,
        "Aging Bucket": inv.agingBucket,
        "Days Overdue": inv.daysOverdue,
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, "Tax Invoices");

      if (exportFmt === "xlsx") {
        const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
        return new NextResponse(buf, {
          status: 200,
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="leon-tax-invoices-${new Date().toISOString().slice(0, 10)}.xlsx"`,
          },
        });
      }

      const csv = XLSX.utils.sheet_to_csv(ws);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="leon-tax-invoices-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    const summary = {
      totalCount: invoicesWithAging.length,
      totalInvoiced: invoicesWithAging
        .filter((i: any) => !["Cancelled", "WrittenOff"].includes(i.status))
        .reduce((acc: number, i: any) => acc + Number(i.totalAmount || 0), 0),
      totalCollected: invoicesWithAging
        .filter((i: any) => !["Cancelled", "WrittenOff"].includes(i.status))
        .reduce((acc: number, i: any) => acc + Number(i.paidAmount || 0), 0),
      totalRemaining: invoicesWithAging
        .filter((i: any) => !["Cancelled", "WrittenOff"].includes(i.status))
        .reduce((acc: number, i: any) => acc + Number(i.remainingAmount || 0), 0),
      totalVat: invoicesWithAging
        .filter((i: any) => !["Cancelled", "WrittenOff"].includes(i.status))
        .reduce((acc: number, i: any) => acc + Number(i.vatTotal || 0), 0),
      overdueCount: invoicesWithAging.filter((i: any) =>
        ["0-30", "31-60", "61-90", "90+"].includes(i.agingBucket)
      ).length,
      declinedAutoChargeCount: invoicesWithAging.filter((i: any) => i.autoChargeStatus === "Declined").length,
    };

    return NextResponse.json({ invoices: invoicesWithAging, summary, agingSummary });
  } catch (err: any) {
    console.error("GET /api/finance/invoices error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load invoices" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();
    const settings = await getOrCreateFinanceSettings();

    const rawLines = Array.isArray(body.lineItems) ? body.lineItems : [];
    const tollIds: string[] = Array.isArray(body.tollAndFineIds) ? body.tollAndFineIds : [];

    let tollDocs: any[] = [];
    if (tollIds.length > 0) {
      const validIds = tollIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
      tollDocs = await TollAndFineTransaction.find({ _id: { $in: validIds } }).lean();
      for (const t of tollDocs) {
        const lineCategory =
          t.authority === "Salik"
            ? "Salik"
            : t.authority === "Darb"
            ? "Darb"
            : t.category === "Parking"
            ? "Parking"
            : "Fine";

        rawLines.push({
          category: lineCategory,
          description: `${t.authority} • ${t.offenceTitle || t.category}${t.locationOrGate ? ` (${t.locationOrGate})` : ""} [${t.externalRef}]`,
          quantity: 1,
          unitPrice: Number(t.baseAmount || 0) + Number(t.knowledgeFee || 0),
          vatRate: 0,
          sourceRefId: String(t._id),
        });

        if (Number(t.adminFee || 0) > 0) {
          rawLines.push({
            category: "AdminFee",
            description: `Service / Admin Fee — ${t.authority} [${t.externalRef}]`,
            quantity: 1,
            unitPrice: Number(t.adminFee),
            vatRate: settings.vatEnabled ? settings.vatRate : 0,
            sourceRefId: String(t._id),
          });
        }
      }
    }

    if (rawLines.length === 0) {
      return NextResponse.json({ error: "At least one invoice line item or toll/fine is required." }, { status: 400 });
    }

    const contractDoc =
      body.contractId && mongoose.Types.ObjectId.isValid(body.contractId)
        ? ((await Contract.findById(body.contractId).lean()) as any)
        : null;
    const resolvedClientId = body.clientId || (contractDoc?.clientId ? String(contractDoc.clientId) : undefined);
    const resolvedUnitId = body.unitId || (contractDoc?.unitId ? String(contractDoc.unitId) : undefined);

    const clientDoc =
      resolvedClientId && mongoose.Types.ObjectId.isValid(resolvedClientId)
        ? ((await Client.findById(resolvedClientId).select("name trn").lean()) as any)
        : null;
    const unitDoc =
      resolvedUnitId && mongoose.Types.ObjectId.isValid(resolvedUnitId)
        ? ((await Unit.findById(resolvedUnitId).select("make model plate").lean()) as any)
        : null;

    const normalized = normalizeInvoiceLines(
      rawLines,
      settings.vatEnabled ? settings.vatRate : 0,
      settings.vatEnabled !== false
    );

    const invoiceNumber = await generateNextInvoiceNumber();
    const { token, expiresAt } = ensurePaymentLinkToken();
    const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");

    const invoice = await Invoice.create({
      invoiceNumber,
      invoiceType: body.invoiceType || (tollDocs.length > 0 ? "PostRental" : "Rental"),
      contractId: contractDoc?._id,
      clientId: clientDoc?._id,
      unitId: unitDoc?._id,
      companyName: settings.companyName || "Leon Car Rental L.L.C.",
      companyTrn: settings.companyTrn || "",
      customerName: body.customerName || clientDoc?.name || contractDoc?.personalizedPersonName || "Client",
      customerTrn: body.customerTrn || clientDoc?.trn || "",
      vehicleLabel:
        body.vehicleLabel ||
        (unitDoc ? `${unitDoc.make} ${unitDoc.model}${unitDoc.plate ? ` (${unitDoc.plate})` : ""}` : ""),
      lineItems: normalized.lineItems,
      subtotalExclVat: normalized.subtotalExclVat,
      taxableSubtotal: normalized.taxableSubtotal,
      exemptSubtotal: normalized.exemptSubtotal,
      vatTotal: normalized.vatTotal,
      totalAmount: normalized.totalAmount,
      paidAmount: 0,
      remainingAmount: normalized.totalAmount,
      securityDepositIncluded: normalized.securityDepositIncluded,
      finesAndTollsTotal: normalized.finesAndTollsTotal,
      status: body.status === "Draft" ? "Draft" : normalized.totalAmount === 0 ? "Paid" : "Unpaid",
      dueDate: body.dueDate ? new Date(body.dueDate) : new Date(),
      followUpDate: body.followUpDate ? new Date(body.followUpDate) : undefined,
      issuedAt: new Date(),
      notes: body.notes || "",
      authorName: auth.user.name || "Admin",
      paymentLinkToken: token,
      paymentLinkUrl: `${baseUrl}/pay/${token}`,
      paymentLinkExpiresAt: expiresAt,
    });

    if (tollDocs.length > 0) {
      await TollAndFineTransaction.updateMany(
        { _id: { $in: tollDocs.map((t) => t._id) } },
        {
          $set: {
            customerBillingStatus: "Invoiced",
            invoiceId: invoice._id,
          },
        }
      );
    }

    if (body.sendNotification) {
      void sendFinanceNotice({
        invoiceId: String(invoice._id),
        kind: tollDocs.length > 0 ? "toll_notice" : "invoice",
        sendEmail: body.sendEmail !== false,
        sendWhatsApp: body.sendWhatsApp !== false,
      });
    }

    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/finance/invoices error:", err);
    return NextResponse.json({ error: err?.message || "Failed to create invoice" }, { status: 500 });
  }
}
