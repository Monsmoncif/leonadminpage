import mongoose, { Schema, Document, Model } from "mongoose";

export interface IClientPaymentMethod extends Document {
  clientId: mongoose.Types.ObjectId | string;
  contractId?: mongoose.Types.ObjectId | string;
  gateway: "stripe" | "network" | "telr" | "paytabs";
  gatewayCustomerId?: string;
  paymentMethodToken: string;
  mandateId?: string;
  brand: string;
  last4: string;
  expMonth?: number;
  expYear?: number;
  authorizationSigned: boolean;
  authorizationSignedAt?: Date;
  authorizationTextVersion?: string;
  status: "Active" | "Revoked" | "Expired" | "Declined";
  lastDeclinedAt?: Date;
  lastDeclinedReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const clientPaymentMethodSchema = new Schema<IClientPaymentMethod>(
  {
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: true },
    contractId: { type: Schema.Types.ObjectId, ref: "Contract", required: false },
    gateway: {
      type: String,
      enum: ["stripe", "network", "telr", "paytabs"],
      default: "stripe",
    },
    gatewayCustomerId: { type: String, default: "" },
    paymentMethodToken: { type: String, required: true },
    mandateId: { type: String, default: "" },
    brand: { type: String, default: "Card" },
    last4: { type: String, required: true },
    expMonth: { type: Number, required: false },
    expYear: { type: Number, required: false },
    authorizationSigned: { type: Boolean, default: false },
    authorizationSignedAt: { type: Date, required: false },
    authorizationTextVersion: { type: String, default: "v1-uae-mit-post-rental" },
    status: {
      type: String,
      enum: ["Active", "Revoked", "Expired", "Declined"],
      default: "Active",
    },
    lastDeclinedAt: { type: Date, required: false },
    lastDeclinedReason: { type: String, default: "" },
  },
  { timestamps: true }
);

clientPaymentMethodSchema.index({ clientId: 1, status: 1 });
clientPaymentMethodSchema.index({ contractId: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.ClientPaymentMethod) {
  mongoose.deleteModel("ClientPaymentMethod");
}

export const ClientPaymentMethod: Model<IClientPaymentMethod> =
  mongoose.models.ClientPaymentMethod ||
  mongoose.model<IClientPaymentMethod>("ClientPaymentMethod", clientPaymentMethodSchema);
