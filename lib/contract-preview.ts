import { calculateRentalDays } from "@/lib/date-utils";
import { DEFAULT_ADMIN_SIGNATURE } from "@/lib/default-admin-signature";
import { VEHICLE_ANGLES, getExtraPhotoKeys } from "@/components/ui/VehicleInspectionPhotoCapture";

export interface BuildPreviewContractInput {
  baseContract?: any;
  vehicleObj?: any;
  clientObj?: any;
  rentalData: {
    rentalType?: string;
    customerType?: string;
    startDate: string;
    endDate: string;
    checkoutTime?: string;
    checkinTime?: string;
    collectionAmount?: number;
    advancePayment?: number;
    dailyRate?: number;
    dailyKmLimit?: number;
    pricePerExtraKm?: number;
    depositAmount?: number;
    pickupLocation?: string;
    notes?: string;
    babySeatFee?: number;
    deliveryFee?: number;
    salikFees?: number;
    tintingFees?: number;
    cleaningFees?: number;
    checkoutFuelLevel?: number;
    checkoutMileage?: number;
  };
  additionalDriver?: {
    name?: string;
    license?: string;
    nationality?: string;
    phone?: string;
    expiry?: string;
    issuedAt?: string;
  };
  inspectionPhotos?: Record<string, string>;
  customerSignature?: string | null;
  adminSignature?: string | null;
  driverId?: string | null;
  /** Strip any client/additional-driver phone & email before passing into driver-visible state */
  redactContactForDriver?: boolean;
  /** Override calculated daily rate or total amount if caller computes custom handover math */
  dailyRateOverride?: number;
  totalAmountOverride?: number;
  checkoutTimeFormatted?: string;
}

/**
 * Normalizes live wizard state from either `/driver/contracts/new` or `/driver/handover`
 * into the contract shape expected by `OfficialContractDocument` & `ContractPdfPreview`.
 */
export function buildPreviewContractData({
  baseContract,
  vehicleObj,
  clientObj,
  rentalData,
  additionalDriver,
  inspectionPhotos = {},
  customerSignature,
  adminSignature,
  driverId,
  redactContactForDriver = true,
  dailyRateOverride,
  totalAmountOverride,
  checkoutTimeFormatted,
}: BuildPreviewContractInput) {
  const effectiveCheckoutTime =
    checkoutTimeFormatted || rentalData.checkoutTime || baseContract?.checkoutTime || "08:00 AM";

  const totalDays = calculateRentalDays(
    rentalData.startDate,
    rentalData.endDate,
    effectiveCheckoutTime,
    rentalData.checkinTime || baseContract?.checkinTime
  );

  const collectionPrice = Number(rentalData.collectionAmount || 0);
  const extraFees =
    Number(rentalData.babySeatFee || 0) +
    Number(rentalData.deliveryFee || 0) +
    Number(rentalData.salikFees || 0) +
    Number(rentalData.tintingFees || 0) +
    Number(rentalData.cleaningFees || 0);

  const dailyRate =
    dailyRateOverride !== undefined
      ? dailyRateOverride
      : totalDays > 0
        ? Math.round((collectionPrice / totalDays) * 100) / 100
        : collectionPrice;

  const totalAmount =
    totalAmountOverride !== undefined
      ? totalAmountOverride
      : collectionPrice + extraFees;

  const orderedInspectionPhotos = [
    ...VEHICLE_ANGLES.map((angle) => inspectionPhotos[angle] || ""),
    ...getExtraPhotoKeys(inspectionPhotos).map((k) => inspectionPhotos[k]),
  ];

  const safeClient = clientObj
    ? redactContactForDriver
      ? { ...clientObj, phone: "", email: "" }
      : { ...clientObj }
    : {};

  const safeAdditionalPhone = redactContactForDriver
    ? additionalDriver?.phone
      ? "__REDACTED__"
      : ""
    : additionalDriver?.phone || "";

  const normalizedUnit = vehicleObj
    ? {
        make: vehicleObj.make || baseContract?.unitId?.make || "Vehicle",
        model: vehicleObj.model || baseContract?.unitId?.model || "",
        plate: vehicleObj.plate || baseContract?.unitId?.plate || baseContract?.vehiclePlate || "",
        year: vehicleObj.year || baseContract?.unitId?.year || baseContract?.vehicleYear || "",
        color: vehicleObj.color || baseContract?.unitId?.color || baseContract?.vehicleColor || "",
        mileage: vehicleObj.mileage ?? baseContract?.unitId?.mileage ?? baseContract?.unitMileage ?? 0,
      }
    : baseContract?.unitId || {};

  return {
    ...(baseContract || {}),
    contractNumber: baseContract?.contractNumber,
    contractType: baseContract?.contractType || "Shop",
    status: "Active",
    deliveryStatus: "Delivered",
    pickupLocation: rentalData.pickupLocation || baseContract?.pickupLocation || "Main Office",
    rentalType: rentalData.rentalType || baseContract?.rentalType || "Daily",
    customerType: rentalData.customerType || baseContract?.customerType || "B2C",
    totalDays,
    startDate: rentalData.startDate,
    endDate: rentalData.endDate,
    checkoutTime: effectiveCheckoutTime,
    checkinTime: rentalData.checkinTime || baseContract?.checkinTime || "",
    checkoutMileage: Number(
      rentalData.checkoutMileage || normalizedUnit.mileage || baseContract?.checkoutMileage || 0
    ),
    unitMileage: normalizedUnit.mileage || 0,
    checkoutFuelLevel:
      rentalData.checkoutFuelLevel !== undefined ? Number(rentalData.checkoutFuelLevel) : 100,
    dailyKmLimit: Number(rentalData.dailyKmLimit || 0),
    pricePerExtraKm: Number(rentalData.pricePerExtraKm || 0),
    dailyRate,
    depositAmount: Number(rentalData.depositAmount || 0),
    totalAmount,
    advancePayment: Number(rentalData.advancePayment ?? baseContract?.advancePayment ?? 0),
    driverId: driverId !== undefined ? driverId : baseContract?.driverId,
    clientId: safeClient,
    unitId: normalizedUnit,
    additionalDriverName: additionalDriver?.name?.trim() || "",
    additionalDriverLicense: additionalDriver?.license?.trim() || "",
    additionalDriverNationality: additionalDriver?.nationality?.trim() || "",
    additionalDriverPhone: safeAdditionalPhone,
    additionalDriverExpiry: additionalDriver?.expiry || "",
    additionalDriverIssuedAt: additionalDriver?.issuedAt?.trim() || "",
    inspectionPhotos: orderedInspectionPhotos,
    customerSignature: customerSignature || baseContract?.customerSignature || null,
    adminSignature: adminSignature || baseContract?.adminSignature || DEFAULT_ADMIN_SIGNATURE,
    notes: rentalData.notes ?? baseContract?.notes ?? "",
  };
}
