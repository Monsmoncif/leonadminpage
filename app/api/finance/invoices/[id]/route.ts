export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Invoice } from "@/models/Invoice";
import { Payment } from "@/models/Payment";
import { ClientPaymentMethod } from "@/models/ClientPaymentMethod";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { ensurePaymentLinkToken, normalizeInvoiceLines, recalculateInvoicePaidAmount } from "@/lib/finance-engine";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import { sendFinanceNotice } from "@/lib/finance-notifications";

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
      return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
    }

    const invoice = (await Invoice.findById(id)
      .populate({ path: "contractId", select: "contractNumber startDate endDate status deliveryStatus depositAmount", strictPopulate: false })
      .populate({ path: "clientId", select: "name phone email trn creditBalance customerType", strictPopulate: false })
      .populate({ path: "unitId", select: "make model plate year color", strictPopulate: false })
      .lean()) as any;

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const clientObjId = invoice.clientId?._id || invoice.clientId;
    const [payments, savedCards, linkedTolls, settings] = await Promise.all([
      Payment.find({ invoiceId: invoice._id }).sort({ paidAt: -1, createdAt: -1 }).lean(),
      clientObjId
        ? ClientPaymentMethod.find({ clientId: clientObjId, status: { $ne: "Revoked" } }).sort({ createdAt: -1 }).lean()
        : Promise.resolve([]),
      TollAndFineTransaction.find({ invoiceId: invoice._id }).sort({ occurredAt: -1 }).lean(),
      getOrCreateFinanceSettings(),
    ]);

    return NextResponse.json({
      invoice,
      payments,
      savedCards,
      linkedTolls,
      settings,
    });
  } catch (err: any) {
    console.error("GET /api/finance/invoices/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load invoice" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
    }

    const body = await req.json();
    const invoice = await Invoice.findById(id);
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    if (body.action === "generate_payment_link") {
      const { token, expiresAt } = ensurePaymentLinkToken();
      const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
      invoice.paymentLinkToken = token;
      invoice.paymentLinkUrl = `${baseUrl}/pay/${token}`;
      invoice.paymentLinkExpiresAt = expiresAt;
      await invoice.save();
      return NextResponse.json({ invoice, paymentLinkUrl: invoice.paymentLinkUrl });
    }

    if (body.action === "send_notification") {
      if (!invoice.paymentLinkToken) {
        const { token, expiresAt } = ensurePaymentLinkToken();
        const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
        invoice.paymentLinkToken = token;
        invoice.paymentLinkUrl = `${baseUrl}/pay/${token}`;
        invoice.paymentLinkExpiresAt = expiresAt;
        await invoice.save();
      }
      const notice = await sendFinanceNotice({
        invoiceId: String(invoice._id),
        kind: body.noticeKind || (invoice.invoiceType === "PostRental" ? "toll_notice" : "invoice"),
        sendEmail: body.sendEmail !== false,
        sendWhatsApp: body.sendWhatsApp !== false,
      });
      const updated = await Invoice.findById(invoice._id).lean();
      return NextResponse.json({ invoice: updated, notice });
    }

    if (Array.isArray(body.lineItems)) {
      const settings = await getOrCreateFinanceSettings();
      const normalized = normalizeInvoiceLines(
        body.lineItems,
        settings.vatEnabled ? settings.vatRate : 0,
        settings.vatEnabled !== false
      );
      invoice.lineItems = normalized.lineItems;
      invoice.subtotalExclVat = normalized.subtotalExclVat;
      invoice.taxableSubtotal = normalized.taxableSubtotal;
      invoice.exemptSubtotal = normalized.exemptSubtotal;
      invoice.vatTotal = normalized.vatTotal;
      invoice.totalAmount = normalized.totalAmount;
      invoice.finesAndTollsTotal = normalized.finesAndTollsTotal;
    }

    if (body.status) {
      invoice.status = body.status;
    }
    if (body.disputedReason !== undefined) {
      invoice.disputedReason = String(body.disputedReason || "");
      if (invoice.disputedReason.trim()) {
        invoice.autoChargeStatus = "Disputed";
      }
    }
    if (body.followUpDate !== undefined) {
      invoice.followUpDate = body.followUpDate ? new Date(body.followUpDate) : undefined;
    }
    if (body.dueDate !== undefined && body.dueDate) {
      invoice.dueDate = new Date(body.dueDate);
    }
    if (body.notes !== undefined) {
      invoice.notes = String(body.notes || "");
    }

    await invoice.save();
    const updated = await recalculateInvoicePaidAmount(String(invoice._id));

    return NextResponse.json({ invoice: updated });
  } catch (err: any) {
    console.error("PATCH /api/finance/invoices/[id] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to update invoice" }, { status: 500 });
  }
}
