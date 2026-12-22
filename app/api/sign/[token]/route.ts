export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { Contract } from "@/models/Contract";
import { Invoice } from "@/models/Invoice";
import { Notification } from "@/models/Notification";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import { calculateRentalDays, formatDateWords } from "@/lib/date-utils";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    await connectDB();
    const { token } = await params;
    if (!token || token.length < 16) {
      return NextResponse.json({ error: "Invalid signing link" }, { status: 400 });
    }

    const contract = (await Contract.findOne({ remoteSignToken: token })
      .populate({ path: "unitId", select: "make model year color plate", strictPopulate: false })
      .populate({ path: "clientId", select: "name nationality clientType", strictPopulate: false })
      .lean()) as any;

    if (!contract) {
      return NextResponse.json({ error: "Signing link not found or invalid" }, { status: 404 });
    }
    if (contract.status === "Cancelled") {
      return NextResponse.json({ error: "This rental contract has been cancelled." }, { status: 410 });
    }
    if (contract.remoteSignExpiresAt && new Date(contract.remoteSignExpiresAt).getTime() < Date.now()) {
      return NextResponse.json({ error: "This signing link has expired. Please request a fresh link." }, { status: 410 });
    }

    const [invoice, settings] = await Promise.all([
      Invoice.findOne({ contractId: contract._id, invoiceType: "Rental" })
        .select("invoiceNumber totalAmount paidAmount remainingAmount paymentLinkUrl status")
        .lean() as Promise<any>,
      getOrCreateFinanceSettings(),
    ]);

    const days = calculateRentalDays(
      contract.startDate,
      contract.endDate,
      contract.checkoutTime,
      contract.checkinTime
    );

    // Privacy-safe public response (zero internal notes, zero sensitive phone/email/ID numbers)
    return NextResponse.json({
      company: {
        name: settings.companyName || "Leon Car Rental L.L.C.",
        trn: settings.companyTrn || "",
        address: settings.companyAddress || "Dubai, UAE",
        phone: settings.companyPhone || "+971 589 206 713",
      },
      contract: {
        contractNumber: contract.contractNumber || String(contract._id).slice(-6),
        status: contract.status,
        customerName: contract.clientId?.name || contract.personalizedPersonName || "Customer",
        vehicle: contract.unitId
          ? `${contract.unitId.make} ${contract.unitId.model}${contract.unitId.year ? ` (${contract.unitId.year})` : ""}`
          : "Assigned Vehicle",
        plate: contract.unitId?.plate || "",
        color: contract.unitId?.color || "",
        startDate: formatDateWords(contract.startDate),
        endDate: formatDateWords(contract.endDate),
        checkoutTime: contract.checkoutTime || "10:00 AM",
        checkinTime: contract.checkinTime || contract.checkoutTime || "10:00 AM",
        totalDays: days,
        dailyRate: Number(contract.dailyRate || 0),
        totalAmount: Number(contract.totalAmount || 0),
        depositAmount: Number(contract.depositAmount || 0),
        advancePayment: Number(contract.advancePayment || 0),
        dailyKmLimit: Number(contract.dailyKmLimit || 0),
        pricePerExtraKm: Number(contract.pricePerExtraKm || 0),
        pickupLocation: contract.pickupLocation || "Dubai",
        alreadySigned: Boolean(contract.remoteSignedAt || contract.customerSignature),
        remoteSignedAt: contract.remoteSignedAt || contract.signatureMetadata?.signedAt || null,
        customerSignature: contract.customerSignature || null,
      },
      payment: invoice
        ? {
            invoiceNumber: invoice.invoiceNumber,
            remainingAmount: Number(invoice.remainingAmount || 0),
            status: invoice.status,
            paymentLinkUrl: invoice.paymentLinkUrl || null,
          }
        : null,
    });
  } catch (err: any) {
    console.error("GET /api/sign/[token] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to load signing page" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    await connectDB();
    const { token } = await params;
    const body = await req.json();

    const contract = await Contract.findOne({ remoteSignToken: token });
    if (!contract) {
      return NextResponse.json({ error: "Signing link not found" }, { status: 404 });
    }
    if (contract.status === "Cancelled") {
      return NextResponse.json({ error: "This contract has been cancelled." }, { status: 410 });
    }
    if (contract.remoteSignExpiresAt && new Date(contract.remoteSignExpiresAt).getTime() < Date.now()) {
      return NextResponse.json({ error: "This signing link has expired." }, { status: 410 });
    }

    const sig = String(body.customerSignature || "").trim();
    if (!sig || !sig.startsWith("data:image/")) {
      return NextResponse.json({ error: "Please draw your signature before submitting." }, { status: 400 });
    }
    if (!body.acceptedTerms) {
      return NextResponse.json({ error: "Please accept the rental terms and conditions." }, { status: 400 });
    }

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "remote-client";

    const signedAt = new Date();
    contract.customerSignature = sig;
    contract.remoteSignedAt = signedAt;
    contract.remoteSignIp = ip;
    contract.remoteTermsAccepted = true;
    contract.remoteCardAuthConsent = Boolean(body.acceptedMitConsent);
    contract.signatureMetadata = {
      ipAddress: ip,
      gpsLocation: "Remote Digital Signature",
      signedAt,
    };
    await contract.save();

    await Notification.create({
      title: `Contract #${contract.contractNumber || String(contract._id).slice(-6)} Signed Remotely`,
      message: `Customer completed remote digital signature & authorization before handover.`,
      type: "contract",
    });

    const invoice = (await Invoice.findOne({ contractId: contract._id, invoiceType: "Rental" })
      .select("paymentLinkUrl remainingAmount")
      .lean()) as any;

    return NextResponse.json({
      success: true,
      remoteSignedAt: signedAt.toISOString(),
      paymentLinkUrl: invoice?.paymentLinkUrl || null,
      remainingAmount: Number(invoice?.remainingAmount || 0),
    });
  } catch (err: any) {
    console.error("POST /api/sign/[token] error:", err);
    return NextResponse.json({ error: err?.message || "Failed to submit signature" }, { status: 500 });
  }
}
