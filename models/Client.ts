import mongoose, { Schema, Document, Model } from "mongoose";

export interface IClient extends Document {
  name: string;
  companyName?: string;
  trn?: string;
  tradeLicenseNumber?: string;
  customerType?: "B2C" | "B2B";
  firstName?: string;
  middleName?: string;
  lastName?: string;
  gender?: string;
  dateOfBirth?: Date | string;

  phone?: string;
  email: string;
  nationality?: string;
  idNumber?: string; // Passport or National ID or Trade License
  idIssuedBy?: string; // Issuing authority for National ID / Emirates ID
  idIssuedDate?: Date | string; // Issue date of Emirates ID
  idExpiry?: Date | string; // Emirates ID Expiry Date

  // Tourist Passport Details
  passportNumber?: string;
  passportIssuedBy?: string;
  passportIssuedDate?: Date | string;
  passportExpiry?: Date | string;

  // Driving License Details
  licenseNumber?: string;
  licenseIssuedBy?: string;
  licenseIssuedDate?: Date | string;
  licenseExpiry?: Date | string;

  // International Driving License Details
  internationalLicenseNumber?: string;
  internationalLicenseIssuedBy?: string;
  internationalLicenseIssuedDate?: Date | string;
  internationalLicenseExpiry?: Date | string;

  // Visa Details
  visaNumber?: string;
  visaExpiry?: Date | string;

  address?: string;
  clientType?: "Resident" | "Tourist" | "Corporate";
  status: "Active" | "Blacklisted";
  creditBalance?: number;
  documents: string[]; // Cloudinary URLs for uploaded docs
  createdByUserId?: string;
  createdByRole?: string;
  createdAt: Date;
  updatedAt: Date;
}

const clientSchema = new Schema<IClient>(
  {
    name: { type: String, required: true },
    companyName: { type: String, required: false },
    trn: { type: String, required: false },
    tradeLicenseNumber: { type: String, required: false },
    customerType: { type: String, enum: ["B2C", "B2B"], default: "B2C" },
    firstName: { type: String, required: false },
    middleName: { type: String, required: false },
    lastName: { type: String, required: false },
    gender: { type: String, required: false },
    dateOfBirth: { type: Date, required: false },

    phone: { type: String, required: false, default: "N/A" },
    email: { type: String, required: false, default: "" },
    nationality: { type: String, required: false, default: "UAE" },
    idNumber: { type: String, required: false, default: "N/A" },
    idIssuedBy: { type: String, required: false },
    idIssuedDate: { type: Date, required: false },
    idExpiry: { type: Date, required: false },

    // Tourist Passport Details
    passportNumber: { type: String, required: false },
    passportIssuedBy: { type: String, required: false },
    passportIssuedDate: { type: Date, required: false },
    passportExpiry: { type: Date, required: false },

    // Driving License Details
    licenseNumber: { type: String, required: false, default: "N/A" },
    licenseIssuedBy: { type: String, required: false },
    licenseIssuedDate: { type: Date, required: false },
    licenseExpiry: { type: Date, required: false },

    // International Driving License Details
    internationalLicenseNumber: { type: String, required: false },
    internationalLicenseIssuedBy: { type: String, required: false },
    internationalLicenseIssuedDate: { type: Date, required: false },
    internationalLicenseExpiry: { type: Date, required: false },

    // Visa Details
    visaNumber: { type: String, required: false },
    visaExpiry: { type: Date, required: false },

    address: { type: String, required: false, default: "Dubai" },
    clientType: { type: String, enum: ["Resident", "Tourist", "Corporate"], default: "Resident" },
    status: { type: String, enum: ["Active", "Blacklisted"], default: "Active" },
    creditBalance: { type: Number, default: 0 },
    documents: [{ type: String }],
    createdByUserId: { type: String, required: false },
    createdByRole: { type: String, required: false },
  },
  { timestamps: true }
);

clientSchema.index({ createdAt: -1 });
clientSchema.index({ status: 1 });
clientSchema.index({ name: 1 });
clientSchema.index({ phone: 1 });
clientSchema.index({ idNumber: 1 });
clientSchema.index({ customerType: 1 });
clientSchema.index({ companyName: 1 });

if (process.env.NODE_ENV !== "production" && mongoose.models.Client) {
  mongoose.deleteModel("Client");
}

export const Client: Model<IClient> = mongoose.models.Client || mongoose.model<IClient>("Client", clientSchema);
