export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Client } from "@/models/Client";
import { ClientPaymentMethod } from "@/models/ClientPaymentMethod";
import {
  createCardAuthorizationSession,
  retrieveStripeSetupPaymentMethod,
} from "@/lib/payment-gateway";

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
      return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
    }

    const methods = await ClientPaymentMethod.find({ clientId: id })
      .sort({ createdAt: -1 })
      .lean();
    return NextResponse.json({ methods });
  } catch (err: any) {
    console.error("GET /api/clients/[id]/payment-methods error:", err);
    return NextResponse.json({ error: err?.message || "Failed to fetch payment methods" }, { status: 500 });
  }
}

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
      return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });
    }

    const client = (await Client.findById(id).lean()) as any;
    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }

    const body = await req.json();

    // Option 1: Initiate Stripe 3DS Card Setup Checkout Session (or return gateway readiness)
    if (body.action === "create_setup_session") {
      const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
      const existing = (await ClientPaymentMethod.findOne({
        clientId: id,
        gatewayCustomerId: { $ne: "" },
      }).lean()) as any;

      const sessionRes = await createCardAuthorizationSession({
        clientName: client.name,
        clientEmail: client.email,
        clientId: id,
        contractId: body.contractId,
        existingGatewayCustomerId: existing?.gatewayCustomerId,
        successUrl: `${baseUrl}/clients/${id}?setup_session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${baseUrl}/clients/${id}`,
      });

      return NextResponse.json(sessionRes);
    }

    // Option 2: Finalize Stripe 3DS Setup Checkout Session callback
    if (body.action === "confirm_setup_session" && body.sessionId) {
      const existingToken = await ClientPaymentMethod.findOne({
        clientId: id,
        gateway: "stripe",
        paymentMethodToken: String(body.sessionId),
      }).lean();
      if (existingToken) {
        return NextResponse.json({ method: existingToken });
      }

      const pm = await retrieveStripeSetupPaymentMethod(String(body.sessionId));
      const existingByPm = await ClientPaymentMethod.findOne({
        clientId: id,
        paymentMethodToken: pm.paymentMethodToken,
      }).lean();
      if (existingByPm) {
        return NextResponse.json({ method: existingByPm });
      }

      const method = await ClientPaymentMethod.create({
        clientId: id,
        contractId: body.contractId && mongoose.Types.ObjectId.isValid(body.contractId) ? body.contractId : undefined,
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
      });

      return NextResponse.json({ method }, { status: 201 });
    }

    // Option 3: Record tokenized card authorization token (from POS terminal mandate or sandbox/tokenized gateway reference — zero raw PAN)
    const last4 = String(body.last4 || "").replace(/[^0-9]/g, "").slice(-4);
    if (!last4 || last4.length !== 4) {
      return NextResponse.json({ error: "Provide valid 4-digit card last4 or connect Stripe 3DS setup." }, { status: 400 });
    }

    const method = await ClientPaymentMethod.create({
      clientId: id,
      contractId: body.contractId && mongoose.Types.ObjectId.isValid(body.contractId) ? body.contractId : undefined,
      gateway: body.gateway || "stripe",
      gatewayCustomerId: body.gatewayCustomerId || "",
      paymentMethodToken: String(body.paymentMethodToken || `tok_auth_${Date.now()}_${last4}`),
      mandateId: body.mandateId || "",
      brand: body.brand || "Visa",
      last4,
      expMonth: Number(body.expMonth || 12),
      expYear: Number(body.expYear || new Date().getFullYear() + 2),
      authorizationSigned: Boolean(body.authorizationSigned ?? true),
      authorizationSignedAt: body.authorizationSigned === false ? undefined : new Date(),
      status: "Active",
    });

    return NextResponse.json({ method }, { status: 201 });
  } catch (err: any) {
    console.error("POST /api/clients/[id]/payment-methods error:", err);
    return NextResponse.json({ error: err?.message || "Failed to save payment authorization" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const { id } = await params;
    const methodId = req.nextUrl.searchParams.get("methodId");
    if (!methodId || !mongoose.Types.ObjectId.isValid(methodId)) {
      return NextResponse.json({ error: "methodId query param required" }, { status: 400 });
    }

    await ClientPaymentMethod.findOneAndUpdate(
      { _id: methodId, clientId: id },
      { $set: { status: "Revoked" } }
    );
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("DELETE /api/clients/[id]/payment-methods error:", err);
    return NextResponse.json({ error: err?.message || "Failed to revoke payment method" }, { status: 500 });
  }
}
