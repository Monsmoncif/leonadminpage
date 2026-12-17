export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { Invoice } from "@/models/Invoice";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { recordPaymentAndLedger } from "@/lib/finance-engine";
import { createGatewayPaymentCheckout } from "@/lib/payment-gateway";
import { sendFinanceNotice } from "@/lib/finance-notifications";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    await connectDB();
    const { token } = await params;
    if (!token || token.length < 16) {
      return NextResponse.json({ error: "Invalid payment link" }, { status: 400 });
    }

    const invoice = (await Invoice.findOne({ paymentLinkToken: token })
      .select(
        "invoiceNumber invoiceType companyName companyTrn customerName vehicleLabel lineItems subtotalExclVat taxableSubtotal exemptSubtotal vatTotal totalAmount paidAmount remainingAmount status issuedAt dueDate paymentLinkExpiresAt"
      )
      .lean()) as any;

    if (!invoice) {
      return NextResponse.json({ error: "Payment link not found" }, { status: 404 });
    }
    if (invoice.paymentLinkExpiresAt && new Date(invoice.paymentLinkExpiresAt).getTime() < Date.now() && invoice.remainingAmount > 0) {
      return NextResponse.json({ error: "This payment link has expired. Please request a fresh link." }, { status: 410 });
    }

    return NextResponse.json({
      invoice,
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    });
  } catch (err: any) {
    console.error("GET /api/pay/[token] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load invoice link" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    await connectDB();
    const { token } = await params;
    const invoice = (await Invoice.findOne({ paymentLinkToken: token })
      .populate({ path: "clientId", select: "email name", strictPopulate: false })
      .lean()) as any;

    if (!invoice) {
      return NextResponse.json({ error: "Payment link not found" }, { status: 404 });
    }
    if (invoice.remainingAmount <= 0 || invoice.status === "Paid") {
      return NextResponse.json({ error: "Invoice is already settled.", invoice }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");

    if (body.action === "create_checkout") {
      if (!stripeKey) {
        return NextResponse.json({
          liveGateway: false,
          message: "Stripe UAE live card gateway is not connected yet (missing STRIPE_SECRET_KEY).",
        });
      }

      const checkout = await createGatewayPaymentCheckout({
        invoiceNumber: invoice.invoiceNumber,
        amountAed: invoice.remainingAmount,
        customerEmail: invoice.clientId?.email || undefined,
        invoiceId: String(invoice._id),
        successUrl: `${baseUrl}/pay/${token}?paid=1&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${baseUrl}/pay/${token}?cancelled=1`,
      });
      return NextResponse.json(checkout);
    }

    // Confirm completed Stripe Checkout session
    if (body.action === "confirm_stripe_session" && body.sessionId && stripeKey) {
      const res = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(String(body.sessionId))}`,
        { headers: { Authorization: `Bearer ${stripeKey}` } }
      );
      const sessionData = await res.json().catch(() => ({}));
      if (!res.ok || sessionData.payment_status !== "paid") {
        return NextResponse.json({ error: "Payment not verified as completed with Stripe." }, { status: 400 });
      }

      const amountAed = Number(sessionData.amount_total || 0) / 100 || Number(invoice.remainingAmount);
      const payment = await recordPaymentAndLedger({
        direction: "inflow",
        category: invoice.invoiceType === "PostRental" ? "TollsAndFines" : "Rental",
        contractId: invoice.contractId ? String(invoice.contractId) : undefined,
        clientId: invoice.clientId?._id ? String(invoice.clientId._id) : undefined,
        unitId: invoice.unitId ? String(invoice.unitId) : undefined,
        invoiceId: String(invoice._id),
        method: "Card",
        depositTo: "BankAccount",
        reference: String(sessionData.payment_intent || body.sessionId),
        syncKey: `stripe_session:${body.sessionId}`,
        gateway: "stripe",
        gatewayChargeId: String(sessionData.payment_intent || body.sessionId),
        amount: amountAed,
        vatAmount: invoice.vatTotal,
        paidAt: new Date(),
        authorName: "Customer Online Checkout",
        notes: `Paid online via Stripe Payment Link (${invoice.invoiceNumber})`,
        clientName: invoice.customerName,
        carModel: invoice.vehicleLabel,
      });

      await TollAndFineTransaction.updateMany(
        { invoiceId: invoice._id, customerBillingStatus: "Invoiced" },
        { $set: { customerBillingStatus: "Paid" } }
      );

      void sendFinanceNotice({
        invoiceId: String(invoice._id),
        kind: "receipt",
        receiptNumber: payment?.receiptNumber,
        amountPaid: amountAed,
        sendEmail: true,
        sendWhatsApp: true,
      });

      const refreshed = await Invoice.findById(invoice._id).lean();
      return NextResponse.json({ success: true, payment, invoice: refreshed });
    }

    // Explicit Sandbox Demo Checkout only when STRIPE_SECRET_KEY is not configured
    if (body.confirmSandboxPayment && !stripeKey) {
      const payment = await recordPaymentAndLedger({
        direction: "inflow",
        category: invoice.invoiceType === "PostRental" ? "TollsAndFines" : "Rental",
        contractId: invoice.contractId ? String(invoice.contractId) : undefined,
        clientId: invoice.clientId?._id ? String(invoice.clientId._id) : undefined,
        unitId: invoice.unitId ? String(invoice.unitId) : undefined,
        invoiceId: String(invoice._id),
        method: "Card",
        depositTo: "BankAccount",
        reference: `SANDBOX-${Date.now()}`,
        syncKey: `sandbox_link:${String(invoice._id)}:${Date.now()}`,
        gateway: "manual",
        amount: invoice.remainingAmount,
        vatAmount: invoice.vatTotal,
        paidAt: new Date(),
        authorName: "Sandbox Checkout",
        notes: `Sandbox Payment Link Confirmation (${invoice.invoiceNumber})`,
        clientName: invoice.customerName,
        carModel: invoice.vehicleLabel,
      });

      await TollAndFineTransaction.updateMany(
        { invoiceId: invoice._id, customerBillingStatus: "Invoiced" },
        { $set: { customerBillingStatus: "Paid" } }
      );

      const refreshed = await Invoice.findById(invoice._id).lean();
      return NextResponse.json({ success: true, sandbox: true, payment, invoice: refreshed });
    }

    return NextResponse.json({ error: "Unsupported payment action." }, { status: 400 });
  } catch (err: any) {
    console.error("POST /api/pay/[token] error:", err);
    return NextResponse.json({ error: err?.message || "Payment execution failed" }, { status: 500 });
  }
}
