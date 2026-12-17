export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import connectDB from "@/lib/db";
import { Invoice } from "@/models/Invoice";
import { ClientPaymentMethod } from "@/models/ClientPaymentMethod";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { recordPaymentAndLedger } from "@/lib/finance-engine";
import { retrieveStripeSetupPaymentMethod } from "@/lib/payment-gateway";
import { sendFinanceNotice } from "@/lib/finance-notifications";

function verifyStripeSignature(rawBody: string, sigHeader: string, secret: string): boolean {
  try {
    const parts = Object.fromEntries(sigHeader.split(",").map((kv) => kv.split("=")));
    const timestamp = parts.t;
    const v1 = parts.v1;
    if (!timestamp || !v1) return false;
    const signedPayload = `${timestamp}.${rawBody}`;
    const expected = crypto.createHmac("sha256", secret).update(signedPayload, "utf8").digest("hex");
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    const sigHeader = req.headers.get("stripe-signature") || "";

    if (webhookSecret && !verifyStripeSignature(rawBody, sigHeader, webhookSecret)) {
      return NextResponse.json({ error: "Invalid Stripe signature" }, { status: 400 });
    }

    const event = JSON.parse(rawBody);
    await connectDB();

    if (event.type === "checkout.session.completed") {
      const session = event.data?.object;
      if (session?.mode === "setup" && session.metadata?.leonClientId) {
        const pm = await retrieveStripeSetupPaymentMethod(String(session.id));
        await ClientPaymentMethod.findOneAndUpdate(
          { clientId: session.metadata.leonClientId, paymentMethodToken: pm.paymentMethodToken },
          {
            $set: {
              clientId: session.metadata.leonClientId,
              gateway: "stripe",
              gatewayCustomerId: pm.gatewayCustomerId,
              paymentMethodToken: pm.paymentMethodToken,
              mandateId: pm.mandateId,
              brand: pm.brand,
              last4: pm.last4,
              expMonth: pm.expMonth,
              expYear: pm.expYear,
              authorizationSigned: true,
              authorizationSignedAt: new Date(),
              status: "Active",
            },
          },
          { upsert: true, new: true }
        );
      } else if (session?.mode === "payment" && session.metadata?.leonInvoiceId && session.payment_status === "paid") {
        const invoice = (await Invoice.findById(session.metadata.leonInvoiceId).lean()) as any;
        if (invoice) {
          const amountAed = Number(session.amount_total || 0) / 100 || Number(invoice.remainingAmount);
          const payment = await recordPaymentAndLedger({
            direction: "inflow",
            category: invoice.invoiceType === "PostRental" ? "TollsAndFines" : "Rental",
            contractId: invoice.contractId ? String(invoice.contractId) : undefined,
            clientId: invoice.clientId ? String(invoice.clientId) : undefined,
            unitId: invoice.unitId ? String(invoice.unitId) : undefined,
            invoiceId: String(invoice._id),
            method: "Card",
            depositTo: "BankAccount",
            reference: String(session.payment_intent || session.id),
            syncKey: `stripe_session:${session.id}`,
            gateway: "stripe",
            gatewayChargeId: String(session.payment_intent || session.id),
            amount: amountAed,
            vatAmount: invoice.vatTotal,
            paidAt: new Date(),
            authorName: "Stripe Webhook",
            notes: `Stripe Webhook Settlement (${invoice.invoiceNumber})`,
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
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err: any) {
    console.error("POST /api/webhooks/stripe error:", err);
    return NextResponse.json({ error: err?.message || "Webhook processing failed" }, { status: 500 });
  }
}
