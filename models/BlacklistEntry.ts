import mongoose, { Schema, Document, Model } from "mongoose";

export type BlacklistReason =
  | "Unpaid Balance"
  | "Traffic Fines / Tolls"
  | "Vehicle Damage"
  | "Late Return / Theft Risk"
  | "Fraud / Invalid Docs"
  | "Other";

export interface IBlacklistEntry extends Document {
  clientId?: mongoose.Types.ObjectId | string;
  fullName: string;
  phone?: string;
  normalizedPhone?: string;
  idNumber?: string;
  passportNumber?: string;
  licenseNumber?: string;
  reason: BlacklistReason;
  severity: "HardBlock" | "Warning";
  amountOwed: number;
  notes?: string;
  status: "Active" | "Resolved";
  addedBy?: string;
  resolvedAt?: Date;
  resolvedBy?: string;
  resolvedNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

export function normalizeLookupPhone(raw?: string | null): string {
  if (!raw) return "";
  return String(raw).replace(/[^0-9]/g, "").slice(-9);
}

export function normalizeLookupDoc(raw?: string | null): string {
  if (!raw) return "";
  const cleaned = String(raw).trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!cleaned || cleaned === "NA" || cleaned === "NONE") return "";
  return cleaned;
}

const blacklistEntrySchema = new Schema<IBlacklistEntry>(
  {
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: false },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, default: "", trim: true },
    normalizedPhone: { type: String, default: "" },
    idNumber: { type: String, default: "", trim: true },
    passportNumber: { type: String, default: "", trim: true },
    licenseNumber: { type: String, default: "", trim: true },
    reason: {
      type: String,
      enum: [
        "Unpaid Balance",
        "Traffic Fines / Tolls",
        "Vehicle Damage",
        "Late Return / Theft Risk",
        "Fraud / Invalid Docs",
        "Other",
      ],
      default: "Unpaid Balance",
    },
    severity: {
      type: String,
      enum: ["HardBlock", "Warning"],
      default: "HardBlock",
    },
    amountOwed: { type: Number, default: 0 },
    notes: { type: String, default: "" },
    status: {
      type: String,
      enum: ["Active", "Resolved"],
      default: "Active",
    },
    addedBy: { type: String, default: "Admin" },
    resolvedAt: { type: Date, required: false },
    resolvedBy: { type: String, required: false },
    resolvedNote: { type: String, required: false },
  },
  { timestamps: true }
);

blacklistEntrySchema.index({ status: 1, createdAt: -1 });
blacklistEntrySchema.index({ clientId: 1, status: 1 });
blacklistEntrySchema.index({ normalizedPhone: 1, status: 1 });
blacklistEntrySchema.index({ idNumber: 1, status: 1 });
blacklistEntrySchema.index({ passportNumber: 1, status: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.BlacklistEntry) {
  mongoose.deleteModel("BlacklistEntry");
}

export const BlacklistEntry: Model<IBlacklistEntry> =
  mongoose.models.BlacklistEntry ||
  mongoose.model<IBlacklistEntry>("BlacklistEntry", blacklistEntrySchema);
