import mongoose, { Schema, Document, Model } from "mongoose";

export type TrafficAuthority =
  | "RTA"
  | "Dubai Police"
  | "Abu Dhabi Police"
  | "Sharjah Police"
  | "Ajman Police"
  | "Salik"
  | "Darb"
  | "Parkin"
  | "Mawaqif";

export type TrafficCategory = "Fine" | "Toll" | "Parking";

export type CustomerBillingStatus =
  | "Unmatched"
  | "CompanyExpense"
  | "PendingReview"
  | "Invoiced"
  | "Paid"
  | "Disputed";

export interface ITollAndFineTransaction extends Document {
  authority: TrafficAuthority;
  category: TrafficCategory;
  externalRef: string;
  plateNumber: string;
  normalizedPlate: string;
  occurredAt: Date;
  locationOrGate: string;
  offenceTitle: string;
  baseAmount: number;
  knowledgeFee: number;
  adminFee: number;
  vatAmount: number;
  totalBilledAmount: number;
  authorityStatus: "Unpaid" | "Paid";
  customerBillingStatus: CustomerBillingStatus;
  unitId?: mongoose.Types.ObjectId | string;
  contractId?: mongoose.Types.ObjectId | string;
  clientId?: mongoose.Types.ObjectId | string;
  invoiceId?: mongoose.Types.ObjectId | string;
  isPostReturnNew: boolean;
  cameInAt: Date;
  notes?: string;
  rawPayload?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const tollAndFineSchema = new Schema<ITollAndFineTransaction>(
  {
    authority: {
      type: String,
      enum: [
        "RTA",
        "Dubai Police",
        "Abu Dhabi Police",
        "Sharjah Police",
        "Ajman Police",
        "Salik",
        "Darb",
        "Parkin",
        "Mawaqif",
      ],
      required: true,
    },
    category: {
      type: String,
      enum: ["Fine", "Toll", "Parking"],
      required: true,
    },
    externalRef: { type: String, required: true },
    plateNumber: { type: String, required: true },
    normalizedPlate: { type: String, required: true },
    occurredAt: { type: Date, required: true },
    locationOrGate: { type: String, default: "" },
    offenceTitle: { type: String, default: "" },
    baseAmount: { type: Number, required: true, default: 0 },
    knowledgeFee: { type: Number, default: 0 },
    adminFee: { type: Number, default: 0 },
    vatAmount: { type: Number, default: 0 },
    totalBilledAmount: { type: Number, required: true, default: 0 },
    authorityStatus: {
      type: String,
      enum: ["Unpaid", "Paid"],
      default: "Unpaid",
    },
    customerBillingStatus: {
      type: String,
      enum: [
        "Unmatched",
        "CompanyExpense",
        "PendingReview",
        "Invoiced",
        "Paid",
        "Disputed",
      ],
      default: "Unmatched",
    },
    unitId: { type: Schema.Types.ObjectId, ref: "Unit", required: false },
    contractId: { type: Schema.Types.ObjectId, ref: "Contract", required: false },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: false },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice", required: false },
    isPostReturnNew: { type: Boolean, default: false },
    cameInAt: { type: Date, default: Date.now },
    notes: { type: String, default: "" },
    rawPayload: { type: Schema.Types.Mixed, required: false },
  },
  { timestamps: true }
);

tollAndFineSchema.index({ authority: 1, externalRef: 1 }, { unique: true });
tollAndFineSchema.index({ normalizedPlate: 1, occurredAt: -1 });
tollAndFineSchema.index({ contractId: 1, customerBillingStatus: 1 });
tollAndFineSchema.index({ clientId: 1, customerBillingStatus: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.TollAndFineTransaction) {
  mongoose.deleteModel("TollAndFineTransaction");
}

export const TollAndFineTransaction: Model<ITollAndFineTransaction> =
  mongoose.models.TollAndFineTransaction ||
  mongoose.model<ITollAndFineTransaction>("TollAndFineTransaction", tollAndFineSchema);
