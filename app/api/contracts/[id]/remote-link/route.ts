export const dynamic = "force-dynamic";
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import connectDB from "@/lib/db";
import { Contract } from "@/models/Contract";
import { Invoice } from "@/models/Invoice";
import { Client } from "@/models/Client";
import { Unit } from "@/models/Unit";
import { ensurePaymentLinkToken, syncContractFinanceRecord } from "@/lib/finance-engine";
import { sendWhatsApp } from "@/lib/whatsapp";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid contract ID" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const contract = await Contract.findById(id);
    if (!contract) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }
    if (contract.status === "Cancelled") {
      return NextResponse.json({ error: "Cannot generate sign link for a cancelled contract." }, { status: 400 });
    }

    const isExpired =
      contract.remoteSignExpiresAt && new Date(contract.remoteSignExpiresAt).getTime() < Date.now();
    if (!contract.remoteSignToken || isExpired || body.regenerate) {
      contract.remoteSignToken = crypto.randomBytes(20).toString("hex");
      contract.remoteSignExpiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      await contract.save();
    }

    // Ensure invoice & payment link exist so client can pay immediately after signing
    try {
      let inv = await Invoice.findOne({ contractId: contract._id, invoiceType: "Rental" });
      if (!inv) {
        await syncContractFinanceRecord(String(contract._id), (session.user as any)?.name || "Admin");
        inv = await Invoice.findOne({ contractId: contract._id, invoiceType: "Rental" });
      }
      if (inv && !inv.paymentLinkToken) {
        const { token, expiresAt } = ensurePaymentLinkToken();
        const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
        inv.paymentLinkToken = token;
        inv.paymentLinkUrl = `${baseUrl}/pay/${token}`;
        inv.paymentLinkExpiresAt = expiresAt;
        await inv.save();
      }
    } catch {
      // Non-fatal if contract is Personalized with 0 amount
    }

    const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
    const signUrl = `${baseUrl}/sign/${contract.remoteSignToken}`;

    let whatsappSent = false;
    if (body.sendWhatsApp && contract.clientId) {
      const [clientDoc, unitDoc] = await Promise.all([
        Client.findById(contract.clientId).select("name phone").lean() as Promise<any>,
        Unit.findById(contract.unitId).select("make model plate").lean() as Promise<any>,
      ]);
      if (clientDoc?.phone && clientDoc.phone !== "N/A") {
        const carLabel = unitDoc ? `${unitDoc.make} ${unitDoc.model} (${unitDoc.plate})` : "your rental vehicle";
        const msg = [
          `Hello ${clientDoc.name || "Valued Customer"} 👋`,
          `Please review and sign your Leon Car Rental Agreement #${contract.contractNumber || String(contract._id).slice(-6)} for ${carLabel} before delivery:`,
          signUrl,
          "",
          `مرحباً ${clientDoc.name || "عميلنا العزيز"}، يرجى مراجعة وتوقيع عقد الإيجار إلكترونياً قبل تسليم السيارة عبر الرابط أعلاه.`,
        ].join("\n");
        const wa = await sendWhatsApp({ to: clientDoc.phone, message: msg }).catch(() => null);
        whatsappSent = Boolean(wa?.success);
      }
    }

    return NextResponse.json({
      success: true,
      signUrl,
      token: contract.remoteSignToken,
      expiresAt: contract.remoteSignExpiresAt,
      alreadySigned: Boolean(contract.remoteSignedAt),
      whatsappSent,
    });
  } catch (err: any) {
    console.error("POST /api/contracts/[id]/remote-link error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to generate remote sign link" },
      { status: 500 }
    );
  }
}
