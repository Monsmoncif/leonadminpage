import mongoose, { Schema, Document, Model } from "mongoose";

export type PaymentDirection = "inflow" | "refund" | "deposit_apply" | "credit_apply";
export type PaymentCategory =
  | "Rental"
  | "DepositTaken"
  | "DepositRefund"
  | "TollsAndFines"
  | "Damage"
  | "CustomerCredit"
  | "Other";
export type PaymentGatewayMethod =
  | "Cash"
  | "Card"
  | "BankTransfer"
  | "Crypto"
  | "FromDeposit"
  | "FromCredit";

export interface IPayment extends Document {
  receiptNumber: string;
  direction: PaymentDirection;
  category: PaymentCategory;
  contractId?: mongoose.Types.ObjectId | string;
  clientId?: mongoose.Types.ObjectId | string;
  unitId?: mongoose.Types.ObjectId | string;
  invoiceId?: mongoose.Types.ObjectId | string;
  method: PaymentGatewayMethod;
  depositTo: "Cashbox" | "BankAccount";
  reference?: string;
  syncKey?: string;
  gateway?: "manual" | "stripe";
  gatewayChargeId?: string;
  cardLast4?: string;
  cardBrand?: string;
  amount: number;
  status: "Completed" | "Voided" | "Declined";
  voidedAt?: Date;
  voidReason?: string;
  paidAt: Date;
  authorName?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    receiptNumber: { type: String, required: true, unique: true },
    direction: {
      type: String,
      enum: ["inflow", "refund", "deposit_apply", "credit_apply"],
      default: "inflow",
    },
    category: {
      type: String,
      enum: [
        "Rental",
        "DepositTaken",
        "DepositRefund",
        "TollsAndFines",
        "Damage",
        "CustomerCredit",
        "Other",
      ],
      default: "Rental",
    },
    contractId: { type: Schema.Types.ObjectId, ref: "Contract", required: false },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: false },
    unitId: { type: Schema.Types.ObjectId, ref: "Unit", required: false },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice", required: false },
    method: {
      type: String,
      enum: ["Cash", "Card", "BankTransfer", "Crypto", "FromDeposit", "FromCredit"],
      default: "Cash",
    },
    depositTo: {
      type: String,
      enum: ["Cashbox", "BankAccount"],
      default: "Cashbox",
    },
    reference: { type: String, default: "" },
    syncKey: { type: String, sparse: true, unique: true },
    gateway: { type: String, enum: ["manual", "stripe"], default: "manual" },
    gatewayChargeId: { type: String, default: "" },
    cardLast4: { type: String, default: "" },
    cardBrand: { type: String, default: "" },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ["Completed", "Voided", "Declined"],
      default: "Completed",
    },
    voidedAt: { type: Date, required: false },
    voidReason: { type: String, default: "" },
    paidAt: { type: Date, default: Date.now },
    authorName: { type: String, default: "System" },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

paymentSchema.index({ contractId: 1, paidAt: -1 });
paymentSchema.index({ clientId: 1, paidAt: -1 });
paymentSchema.index({ invoiceId: 1, status: 1 });
paymentSchema.index({ paidAt: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.Payment) {
  mongoose.deleteModel("Payment");
}

export const Payment: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>("Payment", paymentSchema);
