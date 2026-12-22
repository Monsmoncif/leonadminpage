import mongoose from "mongoose";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { Invoice } from "@/models/Invoice";
import { Client } from "@/models/Client";
import { Unit } from "@/models/Unit";
import { Contract } from "@/models/Contract";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import {
  ensurePaymentLinkToken,
  generateNextInvoiceNumber,
  normalizeInvoiceLines,
  RawLineItemInput,
} from "@/lib/finance-engine";
import { sendFinanceNotice } from "@/lib/finance-notifications";

export interface BillTollsParams {
  tollAndFineIds: string[];
  sendNotification?: boolean;
  sendEmail?: boolean;
  sendWhatsApp?: boolean;
  authorName?: string;
}

/**
 * Bundles matched PendingReview/Unmatched tolls & fines into PostRental Tax Invoice(s),
 * marks source records as "Invoiced", generates a Payment Link, and notifies the client.
 */
export async function billMatchedTollsAndFines(params: BillTollsParams) {
  const validIds = (params.tollAndFineIds || []).filter((id) =>
    mongoose.Types.ObjectId.isValid(String(id))
  );
  if (validIds.length === 0) {
    return { createdInvoices: [] as any[], count: 0, error: "Select at least one matched toll or fine record." };
  }

  const [records, settings] = await Promise.all([
    TollAndFineTransaction.find({ _id: { $in: validIds } }).lean(),
    getOrCreateFinanceSettings(),
  ]);

  const billable = (records as any[]).filter(
    (r) => !["Paid", "CompanyExpense", "Invoiced"].includes(r.customerBillingStatus)
  );
  if (billable.length === 0) {
    return {
      createdInvoices: [] as any[],
      count: 0,
      error: "Selected records are already invoiced, paid, or company expenses.",
    };
  }

  // Group by contractId (or unassigned clientId) so each rental contract gets a clean itemized statement invoice
  const groups = new Map<string, any[]>();
  for (const r of billable) {
    const key = String(r.contractId || r.clientId || "unassigned");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }

  const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
  const createdInvoices: any[] = [];

  for (const [, groupItems] of groups.entries()) {
    const sample = groupItems[0];
    if (!sample.contractId && !sample.clientId) {
      continue;
    }

    const [contractDoc, clientDoc, unitDoc] = await Promise.all([
      sample.contractId
        ? (Contract.findById(sample.contractId)
            .select("contractNumber personalizedPersonName")
            .lean() as Promise<any>)
        : Promise.resolve(null),
      sample.clientId
        ? (Client.findById(sample.clientId).select("name trn").lean() as Promise<any>)
        : Promise.resolve(null),
      sample.unitId
        ? (Unit.findById(sample.unitId).select("make model plate").lean() as Promise<any>)
        : Promise.resolve(null),
    ]);

    const rawLines: RawLineItemInput[] = [];
    for (const r of groupItems) {
      const lineCategory =
        r.authority === "Salik"
          ? "Salik"
          : r.authority === "Darb"
          ? "Darb"
          : r.category === "Parking"
          ? "Parking"
          : "Fine";

      rawLines.push({
        category: lineCategory,
        description: `${r.authority} — ${r.offenceTitle || r.category}${
          r.locationOrGate ? ` @ ${r.locationOrGate}` : ""
        } (${new Date(r.occurredAt).toLocaleDateString("en-GB")}) [${r.externalRef}]`,
        quantity: 1,
        unitPrice: Number(r.baseAmount || 0) + Number(r.knowledgeFee || 0),
        vatRate: 0,
        sourceRefId: String(r._id),
      });

      if (Number(r.adminFee || 0) > 0) {
        rawLines.push({
          category: "AdminFee",
          description: `Service Fee — ${r.authority} [${r.externalRef}]`,
          quantity: 1,
          unitPrice: Number(r.adminFee),
          vatRate: settings.vatEnabled ? settings.vatRate : 0,
          sourceRefId: String(r._id),
        });
      }
    }

    const normalized = normalizeInvoiceLines(
      rawLines,
      settings.vatEnabled ? settings.vatRate : 0,
      settings.vatEnabled !== false
    );
    const invoiceNumber = await generateNextInvoiceNumber();
    const { token, expiresAt } = ensurePaymentLinkToken();

    const invoice = await Invoice.create({
      invoiceNumber,
      invoiceType: "PostRental",
      contractId: sample.contractId,
      clientId: sample.clientId,
      unitId: sample.unitId,
      companyName: settings.companyName || "Leon Car Rental L.L.C.",
      companyTrn: settings.companyTrn || "",
      customerName: clientDoc?.name || contractDoc?.personalizedPersonName || "Customer",
      customerTrn: clientDoc?.trn || "",
      vehicleLabel: unitDoc
        ? `${unitDoc.make} ${unitDoc.model} (${unitDoc.plate})`
        : groupItems[0]?.plateNumber || "",
      lineItems: normalized.lineItems,
      subtotalExclVat: normalized.subtotalExclVat,
      taxableSubtotal: normalized.taxableSubtotal,
      exemptSubtotal: normalized.exemptSubtotal,
      vatTotal: normalized.vatTotal,
      totalAmount: normalized.totalAmount,
      paidAmount: 0,
      remainingAmount: normalized.totalAmount,
      securityDepositIncluded: 0,
      finesAndTollsTotal: normalized.finesAndTollsTotal,
      status: normalized.totalAmount === 0 ? "Paid" : "Unpaid",
      dueDate: new Date(),
      issuedAt: new Date(),
      notes: `Post-rental Salik/Fines recovery (${groupItems.length} item${
        groupItems.length > 1 ? "s" : ""
      })${contractDoc?.contractNumber ? ` for Contract #${contractDoc.contractNumber}` : ""}`,
      authorName: params.authorName || "Admin",
      paymentLinkToken: token,
      paymentLinkUrl: `${baseUrl}/pay/${token}`,
      paymentLinkExpiresAt: expiresAt,
    });

    await TollAndFineTransaction.updateMany(
      { _id: { $in: groupItems.map((g) => g._id) } },
      { $set: { customerBillingStatus: "Invoiced", invoiceId: invoice._id, isPostReturnNew: false } }
    );

    if (params.sendNotification !== false) {
      void sendFinanceNotice({
        invoiceId: String(invoice._id),
        kind: "toll_notice",
        sendEmail: params.sendEmail !== false,
        sendWhatsApp: params.sendWhatsApp !== false,
      });
    }

    createdInvoices.push(invoice);
  }

  if (createdInvoices.length === 0) {
    return {
      createdInvoices: [] as any[],
      count: 0,
      error: "Selected items must be matched to a rental contract or client before invoicing.",
    };
  }

  return { createdInvoices, count: createdInvoices.length, error: null };
}
