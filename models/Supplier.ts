import mongoose, { Schema, Document, Model } from "mongoose";

export type SupplierCategory =
  | "Maintenance & Garage"
  | "Fuel"
  | "Insurance"
  | "Detailing & Wash"
  | "Parts & Tires"
  | "RTA & Licensing"
  | "Office & Rent"
  | "Other";

export interface ISupplier extends Document {
  name: string;
  category: SupplierCategory;
  trn?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const supplierSchema = new Schema<ISupplier>(
  {
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        "Maintenance & Garage",
        "Fuel",
        "Insurance",
        "Detailing & Wash",
        "Parts & Tires",
        "RTA & Licensing",
        "Office & Rent",
        "Other",
      ],
      default: "Maintenance & Garage",
    },
    trn: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    email: { type: String, default: "", trim: true },
    address: { type: String, default: "", trim: true },
    notes: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

supplierSchema.index({ name: 1 });
supplierSchema.index({ isActive: 1, category: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.Supplier) {
  mongoose.deleteModel("Supplier");
}

export const Supplier: Model<ISupplier> =
  mongoose.models.Supplier || mongoose.model<ISupplier>("Supplier", supplierSchema);
