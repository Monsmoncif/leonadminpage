import mongoose, { Schema, Document, Model } from "mongoose";

export type InvoiceLineCategory =
  | "Rental"
  | "ExtraKm"
  | "Delivery"
  | "BabySeat"
  | "Salik"
  | "Darb"
  | "Fine"
  | "Parking"
  | "Fuel"
  | "Damage"
  | "Discount"
  | "Deposit"
  | "AdminFee"
  | "Cleaning"
  | "Tinting"
  | "Other";

export interface IInvoiceLineItem {
  category: InvoiceLineCategory;
  description: string;
  quantity: number;
  unitPrice: number;
  vatRate: number; // 5 for standard UAE VAT, 0 for deposit / govt tolls & traffic fines
  taxableAmount: number;
  vatAmount: number;
  lineTotal: number;
  sourceRefId?: string;
}

export type InvoiceStatus =
  | "Draft"
  | "Issued"
  | "Unpaid"
  | "PartiallyPaid"
  | "Paid"
  | "Overpaid"
  | "OnHold"
  | "Cancelled"
  | "WrittenOff";

export type AutoChargeStatus =
  | "None"
  | "Approved"
  | "Declined"
  | "Disputed"
  | "ManualReview";

export interface IInvoice extends Document {
  invoiceNumber: string;
  invoiceType: "Rental" | "PostRental" | "CreditNote";
  contractId?: mongoose.Types.ObjectId | string;
  clientId?: mongoose.Types.ObjectId | string;
  unitId?: mongoose.Types.ObjectId | string;
  companyName: string;
  companyTrn: string;
  customerName: string;
  customerTrn?: string;
  vehicleLabel?: string;
  lineItems: IInvoiceLineItem[];
  subtotalExclVat: number;
  taxableSubtotal: number;
  exemptSubtotal: number;
  vatTotal: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  securityDepositIncluded: number;
  finesAndTollsTotal: number;
  status: InvoiceStatus;
  dueDate: Date;
  followUpDate?: Date;
  issuedAt: Date;
  notes?: string;
  authorName?: string;
  paymentLinkToken?: string;
  paymentLinkUrl?: string;
  paymentLinkExpiresAt?: Date;
  lastAutoChargeAttemptAt?: Date;
  autoChargeStatus: AutoChargeStatus;
  autoChargeError?: string;
  disputedReason?: string;
  emailSentAt?: Date;
  whatsappSentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const invoiceLineItemSchema = new Schema<IInvoiceLineItem>(
  {
    category: { type: String, required: true, default: "Other" },
    description: { type: String, required: true },
    quantity: { type: Number, required: true, default: 1 },
    unitPrice: { type: Number, required: true, default: 0 },
    vatRate: { type: Number, required: true, default: 5 },
    taxableAmount: { type: Number, required: true, default: 0 },
    vatAmount: { type: Number, required: true, default: 0 },
    lineTotal: { type: Number, required: true, default: 0 },
    sourceRefId: { type: String, required: false },
  },
  { _id: false }
);

const invoiceSchema = new Schema<IInvoice>(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    invoiceType: {
      type: String,
      enum: ["Rental", "PostRental", "CreditNote"],
      default: "Rental",
    },
    contractId: { type: Schema.Types.ObjectId, ref: "Contract", required: false },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: false },
    unitId: { type: Schema.Types.ObjectId, ref: "Unit", required: false },
    companyName: { type: String, default: "Leon Car Rental L.L.C." },
    companyTrn: { type: String, default: "" },
    customerName: { type: String, required: true, default: "Customer" },
    customerTrn: { type: String, default: "" },
    vehicleLabel: { type: String, default: "" },
    lineItems: { type: [invoiceLineItemSchema], default: [] },
    subtotalExclVat: { type: Number, default: 0 },
    taxableSubtotal: { type: Number, default: 0 },
    exemptSubtotal: { type: Number, default: 0 },
    vatTotal: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    remainingAmount: { type: Number, default: 0 },
    securityDepositIncluded: { type: Number, default: 0 },
    finesAndTollsTotal: { type: Number, default: 0 },
    status: {
      type: String,
      enum: [
        "Draft",
        "Issued",
        "Unpaid",
        "PartiallyPaid",
        "Paid",
        "Overpaid",
        "OnHold",
        "Cancelled",
        "WrittenOff",
      ],
      default: "Unpaid",
    },
    dueDate: { type: Date, default: Date.now },
    followUpDate: { type: Date, required: false },
    issuedAt: { type: Date, default: Date.now },
    notes: { type: String, default: "" },
    authorName: { type: String, default: "System" },
    paymentLinkToken: { type: String, sparse: true, unique: true },
    paymentLinkUrl: { type: String, required: false },
    paymentLinkExpiresAt: { type: Date, required: false },
    lastAutoChargeAttemptAt: { type: Date, required: false },
    autoChargeStatus: {
      type: String,
      enum: ["None", "Approved", "Declined", "Disputed", "ManualReview"],
      default: "None",
    },
    autoChargeError: { type: String, default: "" },
    disputedReason: { type: String, default: "" },
    emailSentAt: { type: Date, required: false },
    whatsappSentAt: { type: Date, required: false },
  },
  { timestamps: true }
);

invoiceSchema.index({ contractId: 1, invoiceType: 1 });
invoiceSchema.index({ clientId: 1, status: 1, dueDate: 1 });
invoiceSchema.index({ status: 1, dueDate: 1 });
invoiceSchema.index({ createdAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.Invoice) {
  mongoose.deleteModel("Invoice");
}

export const Invoice: Model<IInvoice> =
  mongoose.models.Invoice || mongoose.model<IInvoice>("Invoice", invoiceSchema);
