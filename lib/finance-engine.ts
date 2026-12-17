import mongoose from "mongoose";
import crypto from "crypto";
import { getNextSequence } from "@/models/Counter";
import { Invoice, IInvoiceLineItem, InvoiceLineCategory, InvoiceStatus } from "@/models/Invoice";
import { Payment, PaymentCategory, PaymentDirection, PaymentGatewayMethod } from "@/models/Payment";
import { Transaction, AccountingBucket } from "@/models/Transaction";
import { Client } from "@/models/Client";
import { Contract } from "@/models/Contract";
import { Unit } from "@/models/Unit";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import { formatDateWords } from "@/lib/date-utils";

const TAXABLE_CATEGORIES = new Set<InvoiceLineCategory>([
  "Rental",
  "ExtraKm",
  "Delivery",
  "BabySeat",
  "Cleaning",
  "Tinting",
  "AdminFee",
  "Damage",
  "Discount",
  "Fuel",
  "Other",
]);

const EXEMPT_CATEGORIES = new Set<InvoiceLineCategory>([
  "Deposit",
  "Salik",
  "Darb",
  "Fine",
  "Parking",
]);

export function roundMoney(val: number): number {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

export function getDefaultVatRateForCategory(category: InvoiceLineCategory, vatRate = 5, vatEnabled = true): number {
  if (!vatEnabled) return 0;
  if (EXEMPT_CATEGORIES.has(category)) return 0;
  return TAXABLE_CATEGORIES.has(category) ? vatRate : vatRate;
}

export interface RawLineItemInput {
  category: InvoiceLineCategory;
  description: string;
  quantity?: number;
  unitPrice: number;
  vatRate?: number;
  /** If true, unitPrice already includes VAT (used when syncing signed Contract totals so invoice matches contract face value cleanly) */
  vatInclusive?: boolean;
  sourceRefId?: string;
}

export function normalizeInvoiceLines(
  rawItems: RawLineItemInput[],
  defaultVatRate = 5,
  vatEnabled = true
) {
  const lineItems: IInvoiceLineItem[] = [];
  let subtotalExclVat = 0;
  let taxableSubtotal = 0;
  let exemptSubtotal = 0;
  let vatTotal = 0;
  let securityDepositIncluded = 0;
  let finesAndTollsTotal = 0;

  for (const item of rawItems) {
    const qty = Number(item.quantity ?? 1) || 1;
    const vatRate =
      item.vatRate !== undefined
        ? Number(item.vatRate)
        : getDefaultVatRateForCategory(item.category, defaultVatRate, vatEnabled);
    const rawUnitPrice = Number(item.unitPrice) || 0;

    let taxableAmount = 0;
    let vatAmount = 0;
    let lineTotal = 0;
    let normalizedUnitPrice = roundMoney(rawUnitPrice);

    if (item.vatInclusive && vatRate > 0) {
      const gross = roundMoney(qty * rawUnitPrice);
      taxableAmount = roundMoney(gross / (1 + vatRate / 100));
      vatAmount = roundMoney(gross - taxableAmount);
      lineTotal = gross;
      normalizedUnitPrice = roundMoney(taxableAmount / qty);
    } else {
      taxableAmount = roundMoney(qty * rawUnitPrice);
      vatAmount = vatRate > 0 ? roundMoney((taxableAmount * vatRate) / 100) : 0;
      lineTotal = roundMoney(taxableAmount + vatAmount);
    }

    lineItems.push({
      category: item.category,
      description: item.description,
      quantity: qty,
      unitPrice: normalizedUnitPrice,
      vatRate,
      taxableAmount,
      vatAmount,
      lineTotal,
      ...(item.sourceRefId ? { sourceRefId: item.sourceRefId } : {}),
    });

    subtotalExclVat = roundMoney(subtotalExclVat + taxableAmount);
    if (vatRate > 0) {
      taxableSubtotal = roundMoney(taxableSubtotal + taxableAmount);
    } else {
      exemptSubtotal = roundMoney(exemptSubtotal + taxableAmount);
    }
    vatTotal = roundMoney(vatTotal + vatAmount);

    if (item.category === "Deposit") {
      securityDepositIncluded = roundMoney(securityDepositIncluded + lineTotal);
    }
    if (["Salik", "Darb", "Fine", "Parking"].includes(item.category)) {
      finesAndTollsTotal = roundMoney(finesAndTollsTotal + lineTotal);
    }
  }

  const totalAmount = roundMoney(subtotalExclVat + vatTotal);

  return {
    lineItems,
    subtotalExclVat,
    taxableSubtotal,
    exemptSubtotal,
    vatTotal,
    totalAmount,
    securityDepositIncluded,
    finesAndTollsTotal,
  };
}

export function deriveInvoiceStatus(params: {
  totalAmount: number;
  paidAmount: number;
  currentStatus?: InvoiceStatus;
}): { status: InvoiceStatus; remainingAmount: number } {
  const total = roundMoney(Math.max(0, Number(params.totalAmount) || 0));
  const paid = roundMoney(Math.max(0, Number(params.paidAmount) || 0));
  const cur = params.currentStatus;

  if (cur === "Cancelled" || cur === "WrittenOff") {
    return { status: cur, remainingAmount: 0 };
  }
  if (cur === "OnHold" && paid === 0) {
    return { status: "OnHold", remainingAmount: total };
  }
  if (paid > total + 0.01) {
    return { status: "Overpaid", remainingAmount: 0 };
  }
  if (total === 0 || Math.abs(paid - total) <= 0.01) {
    return { status: "Paid", remainingAmount: 0 };
  }
  const remainingAmount = roundMoney(Math.max(0, total - paid));
  if (paid > 0) {
    return { status: "PartiallyPaid", remainingAmount };
  }
  return { status: cur === "Draft" ? "Draft" : "Unpaid", remainingAmount };
}

export function normalizePaymentMethodAndAccount(rawMethod?: string): {
  method: PaymentGatewayMethod;
  depositTo: "Cashbox" | "BankAccount";
} {
  const s = String(rawMethod || "").toLowerCase();
  if (s.includes("fromdeposit") || s.includes("deposit")) {
    return { method: "FromDeposit", depositTo: "Cashbox" };
  }
  if (s.includes("credit")) {
    return { method: "FromCredit", depositTo: "Cashbox" };
  }
  if (s.includes("transfer") || s.includes("bank") || s.includes("wire")) {
    return { method: "BankTransfer", depositTo: "BankAccount" };
  }
  if (s.includes("card") || s.includes("stripe") || s.includes("pos")) {
    return { method: "Card", depositTo: "BankAccount" };
  }
  if (s.includes("crypto") || s.includes("usdt")) {
    return { method: "Crypto", depositTo: "BankAccount" };
  }
  return { method: "Cash", depositTo: "Cashbox" };
}

export function mapPaymentCategoryToAccountingBucket(
  category: PaymentCategory,
  direction: PaymentDirection
): AccountingBucket {
  if (direction === "refund" && category === "DepositRefund") return "SecurityDeposit";
  if (category === "DepositTaken" || category === "DepositRefund") return "SecurityDeposit";
  if (category === "CustomerCredit") return "CustomerCredit";
  if (category === "TollsAndFines") return "TollsAndFinesRecovery";
  return "RentalIncome";
}

export async function generateNextInvoiceNumber(): Promise<string> {
  const seq = await getNextSequence("invoice_number", 100);
  return `INV-${String(seq).padStart(6, "0")}`;
}

export async function generateNextReceiptNumber(isRefund = false): Promise<string> {
  const seq = await getNextSequence(isRefund ? "refund_receipt" : "payment_receipt", 0);
  return `${isRefund ? "RF" : "R"}-${seq}`;
}

export async function generateNextTransactionId(): Promise<string> {
  const seq = await getNextSequence("ledger_txn", 1000);
  return `TXN-${String(seq).padStart(5, "0")}`;
}

/**
 * Records a payment (inflow or refund), creates matching ledger Transaction entries,
 * updates invoice paid/remaining/status, and updates customer credit if applicable.
 */
export async function recordPaymentAndLedger(params: {
  direction?: PaymentDirection;
  category: PaymentCategory;
  contractId?: string;
  clientId?: string;
  unitId?: string;
  invoiceId?: string;
  method?: string;
  depositTo?: "Cashbox" | "BankAccount";
  reference?: string;
  syncKey?: string;
  gateway?: "manual" | "stripe";
  gatewayChargeId?: string;
  cardLast4?: string;
  cardBrand?: string;
  amount: number;
  vatAmount?: number;
  paidAt?: Date;
  authorName?: string;
  notes?: string;
  clientName?: string;
  carModel?: string;
  rentalPeriod?: string;
}) {
  const cleanAmount = roundMoney(Math.max(0, Number(params.amount) || 0));
  if (cleanAmount <= 0) return null;

  // Idempotent guard for automatic contract milestone syncs
  if (params.syncKey) {
    const existing = await Payment.findOne({ syncKey: params.syncKey, status: "Completed" });
    if (existing) {
      return existing;
    }
  }

  const direction: PaymentDirection = params.direction || "inflow";
  const norm = normalizePaymentMethodAndAccount(params.method);
  const depositTo =
    params.depositTo ||
    (params.method ? norm.depositTo : "Cashbox");
  const isRefund = direction === "refund";
  const receiptNumber = await generateNextReceiptNumber(isRefund);

  const paymentDoc = await Payment.create({
    receiptNumber,
    direction,
    category: params.category,
    contractId: params.contractId && mongoose.Types.ObjectId.isValid(params.contractId) ? params.contractId : undefined,
    clientId: params.clientId && mongoose.Types.ObjectId.isValid(params.clientId) ? params.clientId : undefined,
    unitId: params.unitId && mongoose.Types.ObjectId.isValid(params.unitId) ? params.unitId : undefined,
    invoiceId: params.invoiceId && mongoose.Types.ObjectId.isValid(params.invoiceId) ? params.invoiceId : undefined,
    method: norm.method,
    depositTo,
    reference: params.reference || "",
    ...(params.syncKey ? { syncKey: params.syncKey } : {}),
    gateway: params.gateway || "manual",
    gatewayChargeId: params.gatewayChargeId || "",
    cardLast4: params.cardLast4 || "",
    cardBrand: params.cardBrand || "",
    amount: cleanAmount,
    status: "Completed",
    paidAt: params.paidAt || new Date(),
    authorName: params.authorName || "System",
    notes: params.notes || "",
  });

  // Update Customer Credit Balance if crediting/debiting credit wallet
  if (params.clientId && mongoose.Types.ObjectId.isValid(params.clientId)) {
    if (params.category === "CustomerCredit" && direction === "inflow") {
      await Client.findByIdAndUpdate(params.clientId, { $inc: { creditBalance: cleanAmount } });
    } else if (norm.method === "FromCredit" && direction !== "refund") {
      await Client.findByIdAndUpdate(params.clientId, { $inc: { creditBalance: -cleanAmount } });
    }
  }

  // Record matching ledger entry in Transaction model (excluding internal deposit-use transfers if desired, or tagging bucket accurately)
  const bucket = mapPaymentCategoryToAccountingBucket(params.category, direction);
  const txnType = isRefund ? "expense" : "income";
  const txnId = await generateNextTransactionId();
  const vatPortion = roundMoney(Math.max(0, Number(params.vatAmount) || 0));

  await Transaction.create({
    transactionId: txnId,
    type: txnType,
    title: `${receiptNumber} • ${params.category}${params.clientName ? ` — ${params.clientName}` : ""}`,
    category: params.category,
    amount: cleanAmount,
    vatAmount: vatPortion,
    status: "completed",
    date: params.paidAt || new Date(),
    account: depositTo,
    accountingBucket: bucket,
    paymentMethod: norm.method,
    reference: params.reference || receiptNumber,
    syncKey: params.syncKey ? `${params.syncKey}:txn` : undefined,
    systemGenerated: Boolean(params.syncKey || params.gateway === "stripe"),
    contractId: paymentDoc.contractId,
    invoiceId: paymentDoc.invoiceId,
    paymentId: paymentDoc._id,
    clientId: paymentDoc.clientId,
    unitId: paymentDoc.unitId,
    clientName: params.clientName,
    carModel: params.carModel,
    rentalPeriod: params.rentalPeriod,
    notes: params.notes || "",
  });

  // Recompute Invoice paidAmount if allocated to an invoice (deposits do NOT pay down non-deposit invoice lines unless applied directly)
  if (paymentDoc.invoiceId && params.category !== "DepositTaken" && params.category !== "DepositRefund") {
    await recalculateInvoicePaidAmount(String(paymentDoc.invoiceId));
  }

  return paymentDoc;
}

export async function recalculateInvoicePaidAmount(invoiceId: string) {
  const invoice = await Invoice.findById(invoiceId);
  if (!invoice) return null;

  const payments = await Payment.find({
    invoiceId: invoice._id,
    status: "Completed",
    category: { $nin: ["DepositTaken", "DepositRefund"] },
  }).lean();

  let netPaid = 0;
  for (const p of payments) {
    if (p.direction === "refund") netPaid -= Number(p.amount) || 0;
    else netPaid += Number(p.amount) || 0;
  }
  netPaid = roundMoney(Math.max(0, netPaid));

  const nextState = deriveInvoiceStatus({
    totalAmount: invoice.totalAmount,
    paidAmount: netPaid,
    currentStatus: invoice.status,
  });

  invoice.paidAmount = netPaid;
  invoice.remainingAmount = nextState.remainingAmount;
  invoice.status = nextState.status;
  await invoice.save();
  return invoice;
}

/**
 * Synchronizes a Contract with its official Tax Invoice, Payment receipts, and Ledger Transactions.
 * Safe to invoke repeatedly on contract create, handover, edit, or return completion.
 */
export async function syncContractFinanceRecord(contractOrId: any, actorName = "System") {
  if ((mongoose as any).connection && (mongoose as any).connection.readyState === 0) {
    return null;
  }
  const contractId = typeof contractOrId === "object" ? String(contractOrId._id || contractOrId.id) : String(contractOrId);
  if (!contractId || !mongoose.Types.ObjectId.isValid(contractId)) return null;

  const contract: any = await Contract.findById(contractId)
    .populate("clientId")
    .populate("unitId")
    .lean();
  if (!contract) return null;

  const isPersonalized = Boolean(
    contract.contractType === "Personalized" || contract.personalizedPersonName
  );
  const existingInvoice = await Invoice.findOne({ contractId: contract._id, invoiceType: "Rental" });

  if (isPersonalized || contract.status === "Cancelled") {
    if (existingInvoice && existingInvoice.status !== "Paid") {
      existingInvoice.status = "Cancelled";
      existingInvoice.remainingAmount = 0;
      await existingInvoice.save();
    }
    return existingInvoice;
  }

  const settings = await getOrCreateFinanceSettings();
  const vatRate = settings.vatEnabled ? Number(settings.vatRate ?? 5) : 0;

  const clientDoc = contract.clientId && typeof contract.clientId === "object" ? contract.clientId : null;
  const unitDoc = contract.unitId && typeof contract.unitId === "object" ? contract.unitId : null;
  const customerName =
    clientDoc?.companyName || clientDoc?.name || contract.additionalDriverName || "Customer";
  const vehicleLabel = unitDoc
    ? `${unitDoc.make || ""} ${unitDoc.model || ""} (${unitDoc.plate || ""})`.trim()
    : "Vehicle";
  const rentalPeriod = `${formatDateWords(contract.startDate)} - ${formatDateWords(contract.endDate)}`;
  const contractNum = contract.contractNumber || contractId.slice(-6).toUpperCase();

  // Build normalized VAT-aware invoice line items matching Contract financials
  const days = Math.max(1, Number(contract.totalDays) || 1);
  let rentalBase = roundMoney((Number(contract.dailyRate) || 0) * days);
  const feeChargesSum = roundMoney(
    (Number(contract.deliveryCharges) || 0) +
      (Number(contract.babySeatFees) || 0) +
      (Number(contract.cleaningFees) || 0) +
      (Number(contract.tintingFees) || 0) +
      (Number(contract.extraKmCharge) || 0) +
      (Number(contract.damageCharge) || 0) +
      (Number(contract.fuelFees || contract.fuelCharge) || 0) +
      (Number(contract.salikFees || contract.salikCharge) || 0) +
      (Number(contract.parkingFees || contract.parkingCharge) || 0) +
      (Number(contract.finesFees || contract.finesCharge) || 0)
  );
  if (rentalBase <= 0 && Number(contract.totalAmount || 0) > 0) {
    rentalBase = roundMoney(Math.max(0, Number(contract.totalAmount) - feeChargesSum + (Number(contract.discountAmount) || 0)));
  }

  const rawLines: RawLineItemInput[] = [];

  if (rentalBase > 0) {
    rawLines.push({
      category: "Rental",
      description: `Vehicle Rental (${days} ${days === 1 ? "day" : "days"}) — Contract #${contractNum}`,
      quantity: 1,
      unitPrice: rentalBase,
      vatInclusive: true,
    });
  }
  const discountAmt = roundMoney(Number(contract.discountAmount) || 0);
  if (discountAmt > 0) {
    rawLines.push({
      category: "Discount",
      description: "Agreed Rental Discount",
      quantity: 1,
      unitPrice: -discountAmt,
      vatInclusive: true,
    });
  }
  const addFeeLine = (val: any, category: InvoiceLineCategory, desc: string, vatInclusive = true) => {
    const n = roundMoney(Number(val) || 0);
    if (n > 0) {
      rawLines.push({ category, description: desc, quantity: 1, unitPrice: n, vatInclusive });
    }
  };

  addFeeLine(contract.deliveryCharges, "Delivery", "Vehicle Delivery Charge");
  addFeeLine(contract.babySeatFees, "BabySeat", "Child / Baby Seat Fee");
  addFeeLine(contract.cleaningFees, "Cleaning", "Vehicle Cleaning Charge");
  addFeeLine(contract.tintingFees, "Tinting", "Window Tinting Charge");
  addFeeLine(contract.extraKmCharge, "ExtraKm", "Extra Kilometer Overage");
  addFeeLine(contract.damageCharge, "Damage", "Vehicle Damage Assessment Charge");
  addFeeLine(contract.fuelFees || contract.fuelCharge, "Fuel", "Refueling Service Charge");
  // Tolls & Traffic Fines carry 0% VAT
  addFeeLine(contract.salikFees || contract.salikCharge, "Salik", "Salik Toll Crossings (0% VAT)", false);
  addFeeLine(contract.parkingFees || contract.parkingCharge, "Parking", "Parking Fees / Tickets (0% VAT)", false);
  addFeeLine(contract.finesFees || contract.finesCharge, "Fine", "Traffic Violations / Fines (0% VAT)", false);

  const normalized = normalizeInvoiceLines(rawLines, vatRate, settings.vatEnabled);

  let invoice = existingInvoice;
  if (!invoice) {
    const invoiceNumber = await generateNextInvoiceNumber();
    invoice = await Invoice.create({
      invoiceNumber,
      invoiceType: "Rental",
      contractId: contract._id,
      clientId: clientDoc?._id || contract.clientId,
      unitId: unitDoc?._id || contract.unitId,
      companyName: settings.companyName,
      companyTrn: settings.companyTrn,
      customerName,
      customerTrn: clientDoc?.trn || "",
      vehicleLabel,
      lineItems: normalized.lineItems,
      subtotalExclVat: normalized.subtotalExclVat,
      taxableSubtotal: normalized.taxableSubtotal,
      exemptSubtotal: normalized.exemptSubtotal,
      vatTotal: normalized.vatTotal,
      totalAmount: normalized.totalAmount,
      paidAmount: 0,
      remainingAmount: normalized.totalAmount,
      securityDepositIncluded: roundMoney(Number(contract.depositAmount) || 0),
      finesAndTollsTotal: normalized.finesAndTollsTotal,
      status: contract.status === "Draft" ? "Draft" : "Unpaid",
      dueDate: contract.endDate || new Date(),
      issuedAt: contract.deliveredAt || contract.createdAt || new Date(),
      authorName: actorName,
    });
  } else {
    invoice.companyName = settings.companyName;
    invoice.companyTrn = settings.companyTrn;
    invoice.customerName = customerName;
    invoice.customerTrn = clientDoc?.trn || invoice.customerTrn || "";
    invoice.vehicleLabel = vehicleLabel;
    invoice.lineItems = normalized.lineItems;
    invoice.subtotalExclVat = normalized.subtotalExclVat;
    invoice.taxableSubtotal = normalized.taxableSubtotal;
    invoice.exemptSubtotal = normalized.exemptSubtotal;
    invoice.vatTotal = normalized.vatTotal;
    invoice.totalAmount = normalized.totalAmount;
    invoice.securityDepositIncluded = roundMoney(Number(contract.depositAmount) || 0);
    invoice.finesAndTollsTotal = normalized.finesAndTollsTotal;
    if (invoice.status === "Draft" && contract.status !== "Draft") {
      invoice.status = "Unpaid";
    }
    await invoice.save();
  }

  const sharedMeta = {
    contractId: String(contract._id),
    clientId: clientDoc?._id ? String(clientDoc._id) : contract.clientId ? String(contract.clientId) : undefined,
    unitId: unitDoc?._id ? String(unitDoc._id) : contract.unitId ? String(contract.unitId) : undefined,
    invoiceId: String(invoice._id),
    clientName: customerName,
    carModel: vehicleLabel,
    rentalPeriod,
    authorName: actorName,
  };

  // 1. Advance payment receipt
  const adv = roundMoney(Number(contract.advancePayment) || 0);
  if (adv > 0) {
    await recordPaymentAndLedger({
      ...sharedMeta,
      category: "Rental",
      syncKey: `contract:${contractId}:advance`,
      method: contract.paymentMethod || "Cash",
      amount: adv,
      paidAt: contract.createdAt || new Date(),
      notes: `Advance booking payment for Contract #${contractNum}`,
    });
  }

  // 2. Security deposit held (NEVER income)
  const isDeliveredOrDone = Boolean(
    contract.deliveryStatus === "Delivered" ||
      contract.deliveryStatus === "Returned" ||
      contract.status === "Active" ||
      contract.status === "Completed"
  );
  const depositAmt = roundMoney(Number(contract.depositAmount) || 0);
  if (isDeliveredOrDone && depositAmt > 0) {
    await recordPaymentAndLedger({
      ...sharedMeta,
      category: "DepositTaken",
      syncKey: `contract:${contractId}:deposit_taken`,
      method: contract.paymentMethod || "Cash",
      amount: depositAmt,
      paidAt: contract.deliveredAt || contract.startDate || new Date(),
      notes: `Security deposit held for Contract #${contractNum}`,
    });
  }

  // 3. Rental collection recorded as Paid on handover / completion
  if (isDeliveredOrDone && contract.paymentStatus === "Paid") {
    const alreadyPaid = await Payment.find({
      invoiceId: invoice._id,
      status: "Completed",
      category: { $nin: ["DepositTaken", "DepositRefund"] },
    }).lean();
    const sumPaid = roundMoney(
      alreadyPaid.reduce((acc, p) => acc + (p.direction === "refund" ? -Number(p.amount) : Number(p.amount)), 0)
    );
    const shortfall = roundMoney(Math.max(0, invoice.totalAmount - sumPaid));
    if (shortfall > 0.01) {
      await recordPaymentAndLedger({
        ...sharedMeta,
        category: contract.status === "Completed" && (contract.returnAmountCollected || 0) > 0 ? "TollsAndFines" : "Rental",
        syncKey:
          contract.status === "Completed"
            ? `contract:${contractId}:return_settlement:${Math.round(shortfall * 100)}`
            : `contract:${contractId}:handover_paid`,
        method: contract.returnPaymentMethod || contract.paymentMethod || "Cash",
        amount: shortfall,
        vatAmount: invoice.vatTotal,
        paidAt: contract.returnedAt || contract.deliveredAt || new Date(),
        notes: `Contract #${contractNum} collection`,
      });
    }
  }

  return recalculateInvoicePaidAmount(String(invoice._id));
}

export function ensurePaymentLinkToken(): { token: string; expiresAt: Date } {
  const token = crypto.randomBytes(20).toString("hex");
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  return { token, expiresAt };
}
