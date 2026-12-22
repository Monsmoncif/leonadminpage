import mongoose, { Schema, Document, Model } from "mongoose";

export interface ITollPricingRule {
  mode: "AtCost" | "Fixed" | "CostPlusFee";
  fixedOrAdminFee: number;
  applyVatOnFee: boolean;
}

export interface IGoogleDriveBackupSettings {
  enabled: boolean;
  folderId: string;
  includeContracts: boolean;
  includeInvoices: boolean;
  includeSpreadsheets: boolean;
  lastBackupAt?: Date;
  lastBackupStatus?: string;
  lastBackupSummary?: string;
  lastBackupFolderUrl?: string;
}

export interface IFinanceSettings extends Document {
  key: string;
  companyName: string;
  companyTrn: string;
  companyAddress: string;
  companyPhone: string;
  vatEnabled: boolean;
  vatRate: number;
  knowledgeFeeAmount: number;
  salikRule: ITollPricingRule;
  darbRule: ITollPricingRule;
  finesRule: ITollPricingRule;
  parkingRule: ITollPricingRule;
  paymentGatewayProvider: "stripe" | "network" | "telr" | "paytabs";
  autoNotifyCustomerBeforeCharge: boolean;
  autoSyncEnabled: boolean;
  autoSyncIntervalMinutes: number;
  autoInvoiceOnSync: boolean;
  rtaTarsBranchCode: string;
  rtaTarsEmployeeDid: string;
  lastSalikSyncAt?: Date;
  lastDarbSyncAt?: Date;
  lastRtaSyncAt?: Date;
  lastPoliceSyncAt?: Date;
  googleDriveBackup?: IGoogleDriveBackupSettings;
  createdAt: Date;
  updatedAt: Date;
}

const ruleSchema = new Schema<ITollPricingRule>(
  {
    mode: {
      type: String,
      enum: ["AtCost", "Fixed", "CostPlusFee"],
      default: "AtCost",
    },
    fixedOrAdminFee: { type: Number, default: 0 },
    applyVatOnFee: { type: Boolean, default: true },
  },
  { _id: false }
);

const financeSettingsSchema = new Schema<IFinanceSettings>(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    companyName: { type: String, default: "Leon Car Rental L.L.C." },
    companyTrn: { type: String, default: "" },
    companyAddress: { type: String, default: "19D Street - Al Quoz Industrial Area 3 - Dubai, UAE" },
    companyPhone: { type: String, default: "+971 589 206 713" },
    vatEnabled: { type: Boolean, default: true },
    vatRate: { type: Number, default: 5 },
    knowledgeFeeAmount: { type: Number, default: 20 },
    salikRule: {
      type: ruleSchema,
      default: () => ({ mode: "CostPlusFee", fixedOrAdminFee: 1, applyVatOnFee: true }),
    },
    darbRule: {
      type: ruleSchema,
      default: () => ({ mode: "CostPlusFee", fixedOrAdminFee: 1, applyVatOnFee: true }),
    },
    finesRule: {
      type: ruleSchema,
      default: () => ({ mode: "AtCost", fixedOrAdminFee: 0, applyVatOnFee: false }),
    },
    parkingRule: {
      type: ruleSchema,
      default: () => ({ mode: "AtCost", fixedOrAdminFee: 0, applyVatOnFee: false }),
    },
    paymentGatewayProvider: {
      type: String,
      enum: ["stripe", "network", "telr", "paytabs"],
      default: "stripe",
    },
    autoNotifyCustomerBeforeCharge: { type: Boolean, default: true },
    autoSyncEnabled: { type: Boolean, default: true },
    autoSyncIntervalMinutes: { type: Number, default: 60 },
    autoInvoiceOnSync: { type: Boolean, default: false },
    rtaTarsBranchCode: { type: String, default: "" },
    rtaTarsEmployeeDid: { type: String, default: "" },
    lastSalikSyncAt: { type: Date, required: false },
    lastDarbSyncAt: { type: Date, required: false },
    lastRtaSyncAt: { type: Date, required: false },
    lastPoliceSyncAt: { type: Date, required: false },
    googleDriveBackup: {
      enabled: { type: Boolean, default: true },
      folderId: { type: String, default: "" },
      includeContracts: { type: Boolean, default: true },
      includeInvoices: { type: Boolean, default: true },
      includeSpreadsheets: { type: Boolean, default: true },
      lastBackupAt: { type: Date, required: false },
      lastBackupStatus: { type: String, default: "" },
      lastBackupSummary: { type: String, default: "" },
      lastBackupFolderUrl: { type: String, default: "" },
    },
  },
  { timestamps: true }
);

if (process.env.NODE_ENV !== "production" && mongoose.models.FinanceSettings) {
  mongoose.deleteModel("FinanceSettings");
}

export const FinanceSettings: Model<IFinanceSettings> =
  mongoose.models.FinanceSettings ||
  mongoose.model<IFinanceSettings>("FinanceSettings", financeSettingsSchema);

export async function getOrCreateFinanceSettings(): Promise<IFinanceSettings> {
  let doc = await FinanceSettings.findOne({ key: "default" });
  if (!doc) {
    try {
      doc = await FinanceSettings.create({ key: "default" });
    } catch {
      doc = await FinanceSettings.findOne({ key: "default" });
    }
  }
  return doc!;
}
