export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Invoice } from "@/models/Invoice";
import { Client } from "@/models/Client";
import { ClientPaymentMethod } from "@/models/ClientPaymentMethod";
import { Notification } from "@/models/Notification";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import {
  ensurePaymentLinkToken,
  recordPaymentAndLedger,
  roundMoney,
} from "@/lib/finance-engine";
import { chargeOffSessionSavedCard } from "@/lib/payment-gateway";
import { sendFinanceNotice } from "@/lib/finance-notifications";

/**
 * Flowchart 1 Execution Engine:
 * Verify charge & notify -> Check valid card authorization & no dispute ->
 * Request off-session MIT charge -> Approved (Record Payment + Send Receipt) OR Declined (Payment Link + Alert).
 */
export async function POST(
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

    const body = await req.json().catch(() => ({}));
    const invoice = await Invoice.findById(id);
    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const chargeAmount = roundMoney(
      body.amount ? Math.min(Number(body.amount), Number(invoice.remainingAmount || 0)) : Number(invoice.remainingAmount || 0)
    );
    if (chargeAmount <= 0) {
      return NextResponse.json({ error: "Invoice has zero remaining balance to charge." }, { status: 400 });
    }

    const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
    if (!invoice.paymentLinkToken) {
      const { token, expiresAt } = ensurePaymentLinkToken();
      invoice.paymentLinkToken = token;
      invoice.paymentLinkUrl = `${baseUrl}/pay/${token}`;
      invoice.paymentLinkExpiresAt = expiresAt;
    }

    // Step 1: Notify customer pre-charge if requested
    if (body.notifyCustomerFirst) {
      await sendFinanceNotice({
        invoiceId: String(invoice._id),
        kind: "pre_charge",
        sendEmail: true,
        sendWhatsApp: true,
      });
    }

    // Step 2: Check dispute or missing valid card authorization
    if (invoice.disputedReason && invoice.disputedReason.trim() !== "") {
      invoice.autoChargeStatus = "Disputed";
      invoice.autoChargeError = `Charge blocked for manual review: ${invoice.disputedReason}`;
      invoice.lastAutoChargeAttemptAt = new Date();
      await invoice.save();

      await Notification.create({
        title: `Auto-Charge Blocked (Disputed): ${invoice.invoiceNumber}`,
        message: `${invoice.customerName} invoice requires manual review (${invoice.disputedReason}).`,
        type: "alert",
      });

      return NextResponse.json({
        outcome: "ManualReview",
        reason: invoice.autoChargeError,
        invoice,
      });
    }

    const cardQuery: any = {
      status: "Active",
      authorizationSigned: true,
    };
    if (body.paymentMethodId && mongoose.Types.ObjectId.isValid(body.paymentMethodId)) {
      cardQuery._id = body.paymentMethodId;
    } else if (invoice.clientId) {
      cardQuery.clientId = invoice.clientId;
    }

    const savedCard = invoice.clientId ? await ClientPaymentMethod.findOne(cardQuery).sort({ createdAt: -1 }) : null;
    if (!savedCard) {
      invoice.autoChargeStatus = "ManualReview";
      invoice.autoChargeError = "No active signed card authorization token on file. Payment link ready.";
      invoice.lastAutoChargeAttemptAt = new Date();
      await invoice.save();

      return NextResponse.json({
        outcome: "ManualReview",
        reason: invoice.autoChargeError,
        paymentLinkUrl: invoice.paymentLinkUrl,
        invoice,
      });
    }

    // Step 3: Attempt off-session bank charge
    const chargeResult = await chargeOffSessionSavedCard({
      token: savedCard.paymentMethodToken,
      gatewayCustomerId: savedCard.gatewayCustomerId,
      amountAed: chargeAmount,
      description: `Leon Rent Car ${invoice.invoiceType} Invoice ${invoice.invoiceNumber}`,
      invoiceId: String(invoice._id),
      simulateOutcome: body.simulateOutcome,
    });

    invoice.lastAutoChargeAttemptAt = new Date();

    if (chargeResult.status === "Approved") {
      const clientDoc = invoice.clientId
        ? ((await Client.findById(invoice.clientId).select("name").lean()) as any)
        : null;

      const paymentDoc = await recordPaymentAndLedger({
        direction: "inflow",
        category: invoice.invoiceType === "PostRental" ? "TollsAndFines" : "Rental",
        contractId: invoice.contractId ? String(invoice.contractId) : undefined,
        clientId: invoice.clientId ? String(invoice.clientId) : undefined,
        unitId: invoice.unitId ? String(invoice.unitId) : undefined,
        invoiceId: String(invoice._id),
        method: "Card",
        depositTo: "BankAccount",
        reference: chargeResult.chargeId || invoice.invoiceNumber,
        gateway: chargeResult.liveGateway ? "stripe" : "manual",
        gatewayChargeId: chargeResult.chargeId || "",
        cardLast4: savedCard.last4,
        cardBrand: savedCard.brand,
        amount: chargeAmount,
        vatAmount: invoice.vatTotal,
        paidAt: new Date(),
        authorName: auth.user.name || "Auto-Charge",
        notes: `MIT Saved Card Auto-Charge (${savedCard.brand} •••• ${savedCard.last4})`,
        clientName: clientDoc?.name || invoice.customerName,
        carModel: invoice.vehicleLabel,
      });

      invoice.autoChargeStatus = "Approved";
      invoice.autoChargeError = "";
      await invoice.save();

      await TollAndFineTransaction.updateMany(
        { invoiceId: invoice._id, customerBillingStatus: "Invoiced" },
        { $set: { customerBillingStatus: "Paid" } }
      );

      await sendFinanceNotice({
        invoiceId: String(invoice._id),
        kind: "receipt",
        receiptNumber: paymentDoc?.receiptNumber,
        amountPaid: chargeAmount,
        sendEmail: true,
        sendWhatsApp: true,
      });

      const refreshed = await Invoice.findById(invoice._id).lean();
      return NextResponse.json({
        outcome: "Approved",
        liveGateway: chargeResult.liveGateway,
        payment: paymentDoc,
        invoice: refreshed,
      });
    }

    if (chargeResult.status === "Declined") {
      invoice.autoChargeStatus = "Declined";
      invoice.autoChargeError = chargeResult.reason || "Bank declined automatic card charge";
      await invoice.save();

      await ClientPaymentMethod.findByIdAndUpdate(savedCard._id, {
        $set: {
          lastDeclinedAt: new Date(),
          lastDeclinedReason: invoice.autoChargeError,
        },
      });

      await Notification.create({
        title: `Card Auto-Charge Declined: ${invoice.invoiceNumber}`,
        message: `Auto-charge AED ${chargeAmount.toLocaleString()} for ${invoice.customerName} failed (${invoice.autoChargeError}). Payment link generated for follow-up.`,
        type: "alert",
      });

      if (body.sendPaymentLinkOnDecline !== false) {
        await sendFinanceNotice({
          invoiceId: String(invoice._id),
          kind: "payment_link",
          declineReason: invoice.autoChargeError,
          sendEmail: true,
          sendWhatsApp: true,
        });
      }

      return NextResponse.json({
        outcome: "Declined",
        liveGateway: chargeResult.liveGateway,
        reason: invoice.autoChargeError,
        paymentLinkUrl: invoice.paymentLinkUrl,
        invoice,
      });
    }

    // ManualReview (e.g. Stripe not yet connected when live charge requested without simulate flag)
    invoice.autoChargeStatus = "ManualReview";
    invoice.autoChargeError = chargeResult.reason || "Gateway requires manual review or payment link.";
    await invoice.save();

    return NextResponse.json({
      outcome: "ManualReview",
      liveGateway: chargeResult.liveGateway,
      reason: invoice.autoChargeError,
      paymentLinkUrl: invoice.paymentLinkUrl,
      invoice,
    });
  } catch (err: any) {
    console.error("POST /api/finance/invoices/[id]/auto-charge error:", err);
    return NextResponse.json({ error: err?.message || "Failed to run auto-charge" }, { status: 500 });
  }
}
