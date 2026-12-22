import mongoose, { Schema, Document, Model } from "mongoose";

export type AccountingBucket =
  | "RentalIncome"
  | "OutputVAT"
  | "InputVAT"
  | "SecurityDeposit"
  | "CustomerCredit"
  | "TollsAndFinesRecovery"
  | "OperatingExpense"
  | "InternalTransfer";

export interface ITransaction extends Document {
  transactionId: string;
  type: "income" | "expense";
  title: string;
  category: string;
  amount: number;
  vatAmount?: number;
  status: "completed" | "pending" | "overdue" | "voided";
  date: Date;

  // Accounting & ERP linkage fields
  account?: "Cashbox" | "BankAccount";
  accountingBucket?: AccountingBucket;
  paymentMethod?: string;
  reference?: string;
  syncKey?: string;
  systemGenerated?: boolean;
  contractId?: mongoose.Types.ObjectId | string;
  invoiceId?: mongoose.Types.ObjectId | string;
  paymentId?: mongoose.Types.ObjectId | string;
  clientId?: mongoose.Types.ObjectId | string;
  unitId?: mongoose.Types.ObjectId | string;
  supplierId?: mongoose.Types.ObjectId | string;
  supplierName?: string;

  // Display/legacy fields
  clientName?: string;
  carModel?: string;
  rentalPeriod?: string;
  quantity?: number;
  notes?: string;

  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    transactionId: { type: String, required: true, unique: true },
    type: { type: String, enum: ["income", "expense"], required: true },
    title: { type: String, required: true },
    category: { type: String, required: true },
    amount: { type: Number, required: true },
    vatAmount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["completed", "pending", "overdue", "voided"],
      default: "completed",
    },
    date: { type: Date, required: true },

    account: { type: String, enum: ["Cashbox", "BankAccount"], default: "Cashbox" },
    accountingBucket: {
      type: String,
      enum: [
        "RentalIncome",
        "OutputVAT",
        "InputVAT",
        "SecurityDeposit",
        "CustomerCredit",
        "TollsAndFinesRecovery",
        "OperatingExpense",
        "InternalTransfer",
      ],
      default: "RentalIncome",
    },
    paymentMethod: { type: String, default: "Cash" },
    reference: { type: String, default: "" },
    syncKey: { type: String, sparse: true, unique: true },
    systemGenerated: { type: Boolean, default: false },
    contractId: { type: Schema.Types.ObjectId, ref: "Contract", required: false },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice", required: false },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: false },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: false },
    unitId: { type: Schema.Types.ObjectId, ref: "Unit", required: false },
    supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", required: false },
    supplierName: { type: String, default: "" },

    clientName: { type: String },
    carModel: { type: String },
    rentalPeriod: { type: String },
    quantity: { type: Number, default: 1 },
    notes: { type: String, default: "" },
  },
  { timestamps: true }
);

transactionSchema.index({ contractId: 1, date: -1 });
transactionSchema.index({ clientId: 1, date: -1 });
transactionSchema.index({ accountingBucket: 1, status: 1, date: -1 });
transactionSchema.index({ date: -1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.Transaction) {
  mongoose.deleteModel("Transaction");
}

export const Transaction: Model<ITransaction> =
  mongoose.models.Transaction ||
  mongoose.model<ITransaction>("Transaction", transactionSchema);
