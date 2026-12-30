export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { Contract } from "@/models/Contract";
import { Client } from "@/models/Client";
import { Unit } from "@/models/Unit";
import { User } from "@/models/User";
import { Damage } from "@/models/Damage";
import { Log } from "@/models/Log";
import { Notification } from "@/models/Notification";
import { Inspection } from "@/models/Inspection";
import nodemailer from "nodemailer";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { sendClientContractNotification, sendDriverTaskNotification } from "@/lib/contract-notifications";
import { syncUnitStatuses, checkContractDateOverlap } from "@/lib/unit-status";
import { clearPdfCache, clearConsentPdfCache } from "@/lib/pdf-cache";
import { mergeHandoverAndReturnImages, hasAnyValidPhotos } from "@/lib/unit-images";
import { syncContractFinanceRecord } from "@/lib/finance-engine";
import {
  calculateRentalDays,
  parseContractDateToUTCMidnight,
  formatDateToInput,
  getBusinessTodayISO,
  getBusinessTimeFormatted,
  formatDateWords,
  BUSINESS_TIMEZONE,
} from "@/lib/date-utils";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const resolvedParams = await params;

    // Ensure models are registered for populating
    const _c = Client;
    const _u = Unit;
    const _d = User;

    let contract: any = null;
    if (mongoose.Types.ObjectId.isValid(resolvedParams.id)) {
      contract = await Contract.findById(resolvedParams.id)
        .populate({ path: "clientId", strictPopulate: false })
        .populate({ path: "unitId", strictPopulate: false })
        .populate({ path: "driverId", strictPopulate: false })
        .populate({ path: "deliveryDriverId", strictPopulate: false })
        .populate({ path: "returnDriverId", strictPopulate: false })
        .lean();
    }
    if (!contract && !isNaN(Number(resolvedParams.id))) {
      contract = await Contract.findOne({ contractNumber: Number(resolvedParams.id) })
        .populate({ path: "clientId", strictPopulate: false })
        .populate({ path: "unitId", strictPopulate: false })
        .populate({ path: "driverId", strictPopulate: false })
        .populate({ path: "deliveryDriverId", strictPopulate: false })
        .populate({ path: "returnDriverId", strictPopulate: false })
        .lean();
    }

    if (!contract) {
      return NextResponse.json(
        { error: "Contract not found" },
        { status: 404 }
      );
    }


    // Fallback: If inspectionPhotos is empty or undefined, check Inspection model for "Before Rental"
    if (!contract.inspectionPhotos || (Array.isArray(contract.inspectionPhotos) && contract.inspectionPhotos.length === 0)) {
      try {
        const beforeInsp = await Inspection.findOne({ 
          contractId: contract._id, 
          type: "Before Rental" 
        }).lean();
        if (beforeInsp && Array.isArray(beforeInsp.photos) && beforeInsp.photos.length > 0) {
          contract.inspectionPhotos = beforeInsp.photos;
        }
      } catch (inspErr) {
        console.warn("Could not check fallback inspection photos:", inspErr);
      }
    }

    contract.handoverEmailSent = Boolean(contract.handoverEmailSent || contract.handoverEmailSentAt);
    return NextResponse.json(contract, { status: 200 });
  } catch (error: any) {
    console.error("Error fetching contract:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch contract" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const session = await getServerSession(authOptions);
    const userName = session?.user?.name || "System";
    const userRole = (session?.user as any)?.role || "admin";

    const resolvedParams = await params;
    const body = await request.json();

    const existingContract = await Contract.findById(resolvedParams.id);
    if (!existingContract) {
      return NextResponse.json(
        { error: "Contract not found" },
        { status: 404 }
      );
    }

    // Recalculate duration & amount if dates or rates are updated
    const startDateVal = parseContractDateToUTCMidnight(body.startDate ?? existingContract.startDate);
    const endDateVal = parseContractDateToUTCMidnight(body.endDate ?? existingContract.endDate);

    if (!startDateVal || !endDateVal) {
      return NextResponse.json({ error: "Invalid start or end date." }, { status: 400 });
    }

    if (startDateVal > endDateVal) {
      return NextResponse.json(
        { error: "Start date must be before or equal to expected end date. (تاريخ البداية يجب أن يكون قبل أو نفس تاريخ النهاية)" },
        { status: 400 }
      );
    }

    const isPersonalized = Boolean(
      body.contractType === "Personalized" ||
      existingContract.contractType === "Personalized" ||
      body.personalizedPersonName ||
      existingContract.personalizedPersonName
    );

    const dailyRateVal = isPersonalized ? 0 : (body.dailyRate !== undefined ? Number(body.dailyRate) : existingContract.dailyRate);

    const babySeatFees = isPersonalized ? 0 : (body.babySeatFees !== undefined ? Number(body.babySeatFees) : (existingContract.babySeatFees || 0));
    const tintingFees = isPersonalized ? 0 : (body.tintingFees !== undefined ? Number(body.tintingFees) : (existingContract.tintingFees || 0));
    const deliveryCharges = isPersonalized ? 0 : (body.deliveryCharges !== undefined ? Number(body.deliveryCharges) : (existingContract.deliveryCharges || 0));
    const salikFees = body.salikFees !== undefined ? Number(body.salikFees) : (body.salikCharge !== undefined ? Number(body.salikCharge) : (existingContract.salikFees || existingContract.salikCharge || 0));
    const parkingFees = body.parkingFees !== undefined ? Number(body.parkingFees) : (body.parkingCharge !== undefined ? Number(body.parkingCharge) : (existingContract.parkingFees || existingContract.parkingCharge || 0));
    const finesFees = body.finesFees !== undefined ? Number(body.finesFees) : (body.finesCharge !== undefined ? Number(body.finesCharge) : (existingContract.finesFees || existingContract.finesCharge || 0));
    const fuelFees = body.fuelFees !== undefined ? Number(body.fuelFees) : (body.fuelCharge !== undefined ? Number(body.fuelCharge) : (existingContract.fuelFees || existingContract.fuelCharge || 0));
    const cleaningFees = isPersonalized ? 0 : (body.cleaningFees !== undefined ? Number(body.cleaningFees) : (existingContract.cleaningFees || 0));

    const totalDays = calculateRentalDays(startDateVal, endDateVal, body.checkoutTime || existingContract.checkoutTime, body.checkinTime !== undefined ? body.checkinTime : existingContract.checkinTime);
    
    const extraKmCharge = isPersonalized ? 0 : (body.extraKmCharge !== undefined ? Number(body.extraKmCharge) : (existingContract.extraKmCharge || 0));
    const damageCharge = body.damageCharge !== undefined ? Number(body.damageCharge) : (existingContract.damageCharge || 0);

    const totalAmount = isPersonalized
      ? (damageCharge + finesFees + salikFees + parkingFees + fuelFees)
      : ((totalDays * dailyRateVal) + babySeatFees + tintingFees + deliveryCharges + salikFees + parkingFees + finesFees + fuelFees + cleaningFees + extraKmCharge + damageCharge);

    const startChanged =
      body.startDate !== undefined &&
      formatDateToInput(startDateVal) !== formatDateToInput(existingContract.startDate);

    const statusOnlyKeys = new Set(["status", "deliveryStatus", "returnedAt", "checkinTime", "paymentStatus"]);
    const bodyKeys = Object.keys(body || {});
    const isStatusOnlyUpdate = bodyKeys.length > 0 && bodyKeys.every((k) => statusOnlyKeys.has(k));

    const updatedData: any = {
      ...body,
      ...(body.startDate !== undefined ? { startDate: startDateVal } : {}),
      ...(body.endDate !== undefined ? { endDate: endDateVal } : {}),
      ...(startChanged && body.deliveredAt === undefined && existingContract.deliveredAt
        ? { deliveredAt: startDateVal }
        : {}),
      totalDays,
      totalAmount,
      salikFees,
      parkingFees,
      finesFees,
      fuelFees,
      salikCharge: salikFees,
      parkingCharge: parkingFees,
      finesCharge: finesFees,
      fuelCharge: fuelFees,
      advancePayment: body.advancePayment !== undefined ? (Number(body.advancePayment) || 0) : (existingContract.advancePayment || 0),
      // Reset manual handover email lock only when contract content is actually edited (preserve lock on status-only toggles)
      ...(!isStatusOnlyUpdate
        ? {
            handoverEmailSent: false,
            handoverEmailSentAt: null,
            handoverEmailSentTo: "",
            handoverEmailSentByRole: "",
            handoverEmailSentBy: "",
          }
        : {}),
    };

    // Never allow client payload to forge or clear creator / handover actor metadata
    delete updatedData.createdByUserId;
    delete updatedData.createdByRole;
    delete updatedData.deliveredByUserId;
    delete updatedData.deliveredByRole;

    // Validate target vehicle and date conflicts
    const targetUnitId = body.unitId || existingContract.unitId;
    const targetStartDate = body.startDate || existingContract.startDate;
    const targetEndDate = body.endDate || existingContract.endDate;

    if (body.unitId || body.startDate || body.endDate) {
      const targetUnitDoc = await Unit.findById(targetUnitId);
      if (!targetUnitDoc) {
        return NextResponse.json({ error: "Selected vehicle not found." }, { status: 404 });
      }
      if (targetUnitDoc.status === "Maintenance" || targetUnitDoc.status === "Out of Service") {
        return NextResponse.json(
          { error: `Vehicle (${targetUnitDoc.make} ${targetUnitDoc.model} - ${targetUnitDoc.plate}) is currently in ${targetUnitDoc.status} and cannot be assigned.` },
          { status: 400 }
        );
      }

      const conflictingContract: any = await checkContractDateOverlap({
        unitId: targetUnitId,
        startDate: targetStartDate,
        endDate: targetEndDate,
        excludeContractId: resolvedParams.id,
        checkoutTime: body.checkoutTime || existingContract.checkoutTime,
        checkinTime: body.checkinTime || existingContract.checkinTime,
      });

      if (conflictingContract) {
        const conflictEnd = formatDateWords(conflictingContract.endDate);
        const returnHour = conflictingContract.checkinTime || conflictingContract.checkoutTime || "10:00 AM";
        return NextResponse.json(
          { error: `Date Conflict: Vehicle (${targetUnitDoc.make} ${targetUnitDoc.model} - ${targetUnitDoc.plate}) is booked until ${conflictEnd} (${returnHour}). Please select a checkout time after ${returnHour} or choose another car.` },
          { status: 400 }
        );
      }
    }

    if (body.driverId !== undefined) {
      updatedData.driverId = (body.driverId && mongoose.Types.ObjectId.isValid(body.driverId)) ? body.driverId : null;
    }
    if (body.deliveryDriverId !== undefined) {
      updatedData.deliveryDriverId = (body.deliveryDriverId && mongoose.Types.ObjectId.isValid(body.deliveryDriverId)) ? body.deliveryDriverId : null;
    }
    if (body.returnDriverId !== undefined) {
      updatedData.returnDriverId = (body.returnDriverId && mongoose.Types.ObjectId.isValid(body.returnDriverId)) ? body.returnDriverId : null;
    }
    if (body.returnDriver !== undefined) {
      updatedData.returnDriver = body.returnDriver;
    }

    // Sanitize deliveryStatus: only allow valid enum values; strip out non-enums like "Return Scheduled"
    if (updatedData.deliveryStatus && !["Pending", "Delivered", "Returned"].includes(updatedData.deliveryStatus)) {
      delete updatedData.deliveryStatus;
    }

    // Enforce: pending non-personalized contracts can only become Cancelled (not Active/Completed) until handover
    const targetDeliveryStatus = updatedData.deliveryStatus ?? existingContract.deliveryStatus;
    const hasCompletedHandover = Boolean(
      targetDeliveryStatus === "Delivered" ||
      targetDeliveryStatus === "Returned" ||
      existingContract.status === "Completed" ||
      updatedData.deliveredAt ||
      existingContract.deliveredAt ||
      updatedData.handoverCompletedAt ||
      existingContract.handoverCompletedAt
    );

    if (
      !hasCompletedHandover &&
      !isPersonalized &&
      (body.status === "Active" || body.status === "Completed")
    ) {
      return NextResponse.json(
        {
          error:
            "Cannot set status to Active or Completed before vehicle handover. Only Draft or Cancelled is allowed while Pending. (لا يمكن تغيير حالة العقد قبل تسليم السيارة — المتاح فقط مسودة أو ملغي)",
        },
        { status: 400 }
      );
    }

    // Enforce: once a contract is handed over (Delivered/Returned), it can never be Draft
    const willBeHandedOver = Boolean(
      hasCompletedHandover ||
      updatedData.status === "Completed"
    );

    if (body.status === "Draft" && willBeHandedOver) {
      return NextResponse.json(
        { error: "Cannot change a handed-over contract back to Draft. (لا يمكن إرجاع العقد المسلم إلى مسودة)" },
        { status: 400 }
      );
    }

    if (willBeHandedOver && (updatedData.status === "Draft" || (!updatedData.status && existingContract.status === "Draft"))) {
      updatedData.status = targetDeliveryStatus === "Returned" ? "Completed" : "Active";
    }

    if (body.checkoutMileage !== undefined && body.checkoutMileage !== "") {
      const coMileage = Number(body.checkoutMileage);
      if (!isNaN(coMileage) && coMileage >= 0) {
        updatedData.checkoutMileage = coMileage;
        const targetUnitId = body.unitId || existingContract.unitId;
        if (targetUnitId) {
          const uDoc = await Unit.findById(targetUnitId);
          if (uDoc && coMileage > (uDoc.mileage || 0)) {
            uDoc.mileage = coMileage;
            await uDoc.save();
          }
        }
      }
    }

    // Auto-sync deliveryStatus, returnedAt, and checkinTime when completed
    if (body.status === "Completed") {
      updatedData.deliveryStatus = "Returned";
      const completedMoment = body.returnedAt ? new Date(body.returnedAt) : new Date();
      if (isPersonalized) {
        updatedData.returnedAt = completedMoment;
        updatedData.checkinTime = body.checkinTime || getBusinessTimeFormatted(completedMoment);
      } else if (!body.returnedAt && !existingContract.returnedAt) {
        updatedData.returnedAt = completedMoment;
      }
    } else if (body.status && body.status !== "Completed" && existingContract.status === "Completed") {
      if (!body.returnedAt) {
        updatedData.returnedAt = null;
      }
    }

    // Enforce that contract can only be confirmed as Delivered & Active on or after the UAE start date
    const dubaiTodayISO = getBusinessTodayISO();
    const contractStartISO = formatDateToInput(existingContract.startDate);

    const isEarlyHandover = Boolean(contractStartISO && contractStartISO > dubaiTodayISO);
    const isActivating = (body.deliveryStatus === "Delivered" && existingContract.deliveryStatus !== "Delivered") ||
                         (body.status === "Active" && existingContract.status !== "Active");

    if (isActivating && isEarlyHandover) {
      const formattedStart = formatDateWords(existingContract.startDate);
      return NextResponse.json(
        { 
          error: `Contract handover cannot be activated before its start date (${formattedStart}). Handover can be confirmed once the start date arrives.` 
        },
        { status: 400 }
      );
    }

    // When driver or admin marks as Delivered, activate contract if it was Draft and ensure car is Rented
    if (body.deliveryStatus === "Delivered" && existingContract.deliveryStatus !== "Delivered") {
      if (existingContract.status === "Draft") {
        updatedData.status = "Active";
      }
      updatedData.deliveredAt = new Date();
      const actorId = (session?.user as any)?.id;
      const actorRole = String(userRole || "admin").toLowerCase() === "driver" ? "driver" : "admin";
      updatedData.deliveredByRole = actorRole;
      if (actorId && mongoose.Types.ObjectId.isValid(String(actorId))) {
        updatedData.deliveredByUserId = String(actorId);
      }
      if (!updatedData.deliveredBy) {
        updatedData.deliveredBy = userName || (actorRole === "driver" ? "Driver" : "Admin");
      }
      const unitUpdates: any = { status: "Rented" };
      if (body.checkoutMileage !== undefined && Number(body.checkoutMileage) > 0) {
        unitUpdates.mileage = Number(body.checkoutMileage);
      }
      await Unit.findByIdAndUpdate(existingContract.unitId, unitUpdates);

      try {
        const count = await Log.countDocuments();
        await Log.create({
          logId: `LOG-${(count + 1).toString().padStart(3, '0')}`,
          user: userName,
          role: userRole,
          action: "Vehicle Delivered",
          description: `Contract ${existingContract._id.toString().substring(0,8).toUpperCase()} vehicle delivered to client at ${existingContract.pickupLocation || "location"}.`,
          type: "edit",
          ip: "127.0.0.1"
        });

        const clientNameForDelivery = (existingContract.clientId as any)?.name || (existingContract as any).additionalDriverName || "Client";
        const vehicleForDelivery = (existingContract.unitId as any)?.make ? `${(existingContract.unitId as any).make} ${(existingContract.unitId as any).model || ""}`.trim() : "Vehicle";

        await Notification.create({
          title: "Vehicle Delivered",
          message: `Vehicle (${vehicleForDelivery}) delivered to ${clientNameForDelivery} at ${existingContract.pickupLocation || "designated location"}.`,
          type: "contract"
        });
      } catch (logErr) {
        console.error("Failed to log delivery:", logErr);
      }
    }

    // Assign sequential contract number ONLY when vehicle handover is confirmed (Handover completed by Driver or Admin)
    const isHandoverConfirmed = 
      (body.deliveryStatus === "Delivered" && existingContract.deliveryStatus !== "Delivered") ||
      (body.status === "Active" && existingContract.status !== "Active");

    if (isHandoverConfirmed && !existingContract.contractNumber && !updatedData.contractNumber) {
      const lastContract = await Contract.findOne({ contractNumber: { $exists: true, $ne: null } })
        .sort({ contractNumber: -1 })
        .select("contractNumber")
        .lean();

      const nextContractNumber =
        lastContract && typeof (lastContract as any).contractNumber === "number" && (lastContract as any).contractNumber >= 2240
          ? (lastContract as any).contractNumber + 1
          : 2240;

      updatedData.contractNumber = nextContractNumber;
    }

    if (body.isDispatched !== undefined || body.dispatch !== undefined) {
      updatedData.isDispatched = Boolean(body.isDispatched || body.dispatch);
      if (updatedData.isDispatched && !existingContract.dispatchedAt) {
        updatedData.dispatchedAt = new Date();
      }
    }

    const updatedContract = await Contract.findByIdAndUpdate(
      resolvedParams.id,
      updatedData,
      { new: true, runValidators: true }
    );

    if (!updatedContract) {
      return NextResponse.json(
        { error: "Failed to update contract" },
        { status: 500 }
      );
    }

    // Sync Before Rental Inspection photos if inspectionPhotos were updated in Edit Rental Contract
    if (Array.isArray(body.inspectionPhotos)) {
      try {
        await Inspection.updateMany(
          { contractId: existingContract._id, type: "Before Rental" },
          { $set: { photos: body.inspectionPhotos } }
        );
      } catch (inspSyncErr) {
        console.warn("Could not sync Before Rental inspection photos:", inspSyncErr);
      }
    }

    // Invalidate cached PDF so fresh PDF with latest handover mileage, fuel, and signature is generated
    clearPdfCache(resolvedParams.id);
    clearConsentPdfCache(resolvedParams.id);
    if (updatedContract.contractNumber) {
      clearPdfCache(String(updatedContract.contractNumber));
      clearConsentPdfCache(String(updatedContract.contractNumber));
    }
    if (existingContract.contractNumber) {
      clearPdfCache(String(existingContract.contractNumber));
      clearConsentPdfCache(String(existingContract.contractNumber));
    }

    // Auto-send WhatsApp only once vehicle handover is confirmed; Gmail + PDF is sent manually via Actions button
    const isHandoverConfirmation = 
      Boolean(body.notifyClient) ||
      (body.deliveryStatus === "Delivered" && existingContract.deliveryStatus !== "Delivered") ||
      (body.status === "Active" && existingContract.status !== "Active" && (body.deliveryStatus === "Delivered" || existingContract.deliveryStatus === "Delivered"));

    if (isHandoverConfirmation) {
      sendClientContractNotification(resolvedParams.id, "initial", {
        sendEmail: false,
        sendWhatsApp: true,
      }).catch(e => console.error("Client contract send trigger failed (background):", e));

      // Auto-notify admin that vehicle was delivered/handed over
      try {
        const baseUrl = process.env.NEXTAUTH_URL || "http://localhost:3000";
        fetch(`${baseUrl}/api/contracts/notify-admin`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contractId: updatedContract._id.toString(), type: "vehicle_delivered" }),
        }).catch(err => console.error("Failed to notify admin on delivery:", err));
      } catch (e) { console.error("Admin notify trigger failed:", e); }
    }

    // Note: Return / Completed notifications (client thank-you & return alerts) are disabled as requested.

    // Send notifications to driver if newly assigned (delivery or return) in background
    // Delivery driver assigned
    if (body.deliveryDriverId && body.deliveryDriverId !== existingContract.deliveryDriverId?.toString()) {
      sendDriverTaskNotification(body.deliveryDriverId, resolvedParams.id, "delivery_assigned").catch(e => console.error("Delivery driver notify failed (background):", e));
    }

    // Return driver assigned
    if (body.returnDriverId && body.returnDriverId !== existingContract.returnDriverId?.toString()) {
      sendDriverTaskNotification(body.returnDriverId, resolvedParams.id, "return_assigned").catch(e => console.error("Return driver notify failed (background):", e));
    }

    // Legacy: driverId assigned (fallback for old-style assignment)
    if (body.driverId && body.driverId !== existingContract.driverId?.toString() && !body.deliveryDriverId && !body.returnDriverId) {
      sendDriverTaskNotification(body.driverId, resolvedParams.id, "delivery_assigned").catch(e => console.error("Driver notify failed (background):", e));
    }


    // Fetch unit's initial mileage before we possibly update it upon completion
    const unitBeforeUpdate = await Unit.findById(existingContract.unitId);
    const initialMileage = existingContract.checkoutMileage || unitBeforeUpdate?.mileage || 0;

    const hasIncomingReturnPhotos = Array.isArray(body.returnPhotos) && hasAnyValidPhotos(body.returnPhotos);
    const hasIncomingHandoverPhotos = Array.isArray(body.inspectionPhotos) && hasAnyValidPhotos(body.inspectionPhotos);
    const shouldMergeUnitImages = Boolean(
      existingContract.unitId &&
        (hasIncomingReturnPhotos ||
          hasIncomingHandoverPhotos ||
          (body.status === "Completed" && body.status !== existingContract.status) ||
          (body.deliveryStatus === "Delivered" && existingContract.deliveryStatus !== "Delivered"))
    );

    const resolveMergedUnitImages = async (): Promise<string[]> => {
      if (!existingContract.unitId) return [];

      let handoverSource: unknown[] = hasIncomingHandoverPhotos
        ? body.inspectionPhotos
        : hasAnyValidPhotos(updatedContract.inspectionPhotos)
        ? updatedContract.inspectionPhotos
        : hasAnyValidPhotos(existingContract.inspectionPhotos)
        ? existingContract.inspectionPhotos
        : [];

      if (!hasAnyValidPhotos(handoverSource)) {
        try {
          const beforeInsp = (await Inspection.findOne({
            contractId: existingContract._id,
            type: "Before Rental",
          })
            .select("photos")
            .lean()) as any;
          if (beforeInsp && hasAnyValidPhotos(beforeInsp.photos)) {
            handoverSource = beforeInsp.photos;
          }
        } catch {
          // Non-fatal fallback
        }
      }

      if (!hasAnyValidPhotos(handoverSource)) {
        try {
          const prevHandoverContract = (await Contract.findOne({
            unitId: existingContract.unitId,
            status: { $ne: "Cancelled" },
            inspectionPhotos: { $elemMatch: { $nin: [null, ""] } },
          })
            .sort({ deliveredAt: -1, handoverCompletedAt: -1, startDate: -1, createdAt: -1 })
            .select("inspectionPhotos")
            .lean()) as any;
          if (prevHandoverContract && hasAnyValidPhotos(prevHandoverContract.inspectionPhotos)) {
            handoverSource = prevHandoverContract.inspectionPhotos;
          }
        } catch {
          // Non-fatal fallback
        }
      }

      let returnSource: unknown[] = hasIncomingReturnPhotos
        ? body.returnPhotos
        : hasAnyValidPhotos(updatedContract.returnPhotos)
        ? updatedContract.returnPhotos
        : hasAnyValidPhotos(existingContract.returnPhotos)
        ? existingContract.returnPhotos
        : [];

      if (!hasAnyValidPhotos(returnSource)) {
        try {
          const prevReturnContract = (await Contract.findOne({
            unitId: existingContract.unitId,
            status: { $ne: "Cancelled" },
            returnPhotos: { $elemMatch: { $nin: [null, ""] } },
          })
            .sort({ returnedAt: -1, updatedAt: -1, startDate: -1, createdAt: -1 })
            .select("returnPhotos")
            .lean()) as any;
          if (prevReturnContract && hasAnyValidPhotos(prevReturnContract.returnPhotos)) {
            returnSource = prevReturnContract.returnPhotos;
          }
        } catch {
          // Non-fatal fallback
        }
      }

      return mergeHandoverAndReturnImages({
        handoverPhotos: handoverSource,
        returnPhotos: returnSource,
        fallbackUnitImages: unitBeforeUpdate?.images,
      });
    };

    // Sync unit status, mileage, and merged handover+return photos based on contract update
    if (body.status && body.status !== existingContract.status) {
      if (body.status === "Completed" || body.status === "Cancelled") {
        let nextUnitStatus = "Available";
        
        // Check for pending damages
        const hasPendingDamage = await Damage.findOne({ unitId: existingContract.unitId, status: "Pending" });
        if (hasPendingDamage || (body.newDamages && body.newDamages !== "None" && body.newDamages !== "")) {
          nextUnitStatus = "Maintenance";
        }

        const updateData: any = { status: nextUnitStatus };
        if (body.status === "Completed" && body.returnOdometer !== undefined) {
          updateData.mileage = Number(body.returnOdometer);
        }

        // Merge all photos from latest Handover and latest Return instead of overwriting with partial return shots (e.g. odometer only)
        if (shouldMergeUnitImages && body.status === "Completed") {
          const mergedImages = await resolveMergedUnitImages();
          if (mergedImages.length > 0) {
            updateData.images = mergedImages;
            updateData.imagesUpdatedManuallyAt = null;
          }
        }

        await Unit.findByIdAndUpdate(existingContract.unitId, updateData);
        await syncUnitStatuses(existingContract.unitId);
      } else if (body.status === "Active") {
        if (shouldMergeUnitImages) {
          const mergedImages = await resolveMergedUnitImages();
          if (mergedImages.length > 0) {
            await Unit.findByIdAndUpdate(existingContract.unitId, {
              images: mergedImages,
              imagesUpdatedManuallyAt: null,
            });
          }
        }
        await syncUnitStatuses(existingContract.unitId);
      }
    } else if (existingContract.status === "Completed" || body.status === "Completed" || shouldMergeUnitImages) {
      // Editing an existing completed contract return or updating handover photos: sync mileage and merged photos
      const unitEditUpdates: any = {};
      if ((existingContract.status === "Completed" || body.status === "Completed") && body.returnOdometer !== undefined && body.returnOdometer !== "") {
        const retOdo = Number(body.returnOdometer);
        if (!isNaN(retOdo) && retOdo > 0) {
          unitEditUpdates.mileage = retOdo;
        }
      }
      if (shouldMergeUnitImages) {
        const mergedImages = await resolveMergedUnitImages();
        if (mergedImages.length > 0) {
          unitEditUpdates.images = mergedImages;
          unitEditUpdates.imagesUpdatedManuallyAt = null;
        }
      }
      if (Object.keys(unitEditUpdates).length > 0) {
        await Unit.findByIdAndUpdate(existingContract.unitId, unitEditUpdates);
      }
    }

    try {
      const count = await Log.countDocuments();
      const moneyCollectedInfo = body.returnAmountCollected !== undefined
        ? ` Rest of money collected: $${body.returnAmountCollected} (${body.returnPaymentMethod || "Cash"}).`
        : "";

      await Log.create({
        logId: `LOG-${(count + 1).toString().padStart(3, '0')}`,
        user: userName, 
        role: userRole,
        action: body.status === "Completed" ? "Vehicle Returned & Settled" : "Contract Updated",
        description: `Contract ${updatedContract._id.toString().substring(0,8).toUpperCase()} was ${body.status === "Completed" ? "completed/returned" : "updated"}.${moneyCollectedInfo}`,
        type: "edit",
        ip: "127.0.0.1"
      });

      if (body.status === "Completed" && body.status !== existingContract.status && !isPersonalized) {
        // Automatically generate Before and After inspections for Comparison
        try {
          const returnOdo = Number(body.returnOdometer) || initialMileage;
          
          const inspCount = await Inspection.countDocuments();
          
          // Check if Before Rental inspection already exists for this contract
          const existingBefore = await Inspection.findOne({ contractId: existingContract._id, type: "Before Rental" });
          if (!existingBefore) {
            await Inspection.create({
              inspectionId: `INSP-${(inspCount + 1).toString().padStart(4, '0')}`,
              type: "Before Rental",
              contractId: existingContract._id,
              unitId: existingContract.unitId,
              driverId: existingContract.driverId,
              date: existingContract.startDate,
              time: existingContract.checkoutTime || "08:00 AM",
              mileage: initialMileage,
              fuelLevel: Number(existingContract.checkoutFuelLevel || 100),
              damages: "None",
              photos: updatedContract.inspectionPhotos || [],
              status: "Completed"
            });
          }

          // Check if After Rental already exists
          const existingAfter = await Inspection.findOne({ contractId: existingContract._id, type: "After Rental" });
          if (!existingAfter) {
            await Inspection.create({
              inspectionId: `INSP-${(inspCount + (existingBefore ? 1 : 2)).toString().padStart(4, '0')}`,
              type: "After Rental",
              contractId: existingContract._id,
              unitId: existingContract.unitId,
              driverId: existingContract.driverId,
              date: new Date(),
              time: body.checkinTime || new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
              mileage: returnOdo,
              fuelLevel: Number(body.returnFuelLevel !== undefined ? body.returnFuelLevel : (existingContract.returnFuelLevel || 100)),
              damages: body.newDamages || "None",
              photos: updatedContract.returnPhotos || [],
              status: "Completed"
            });
          }

          // Check if damages reported, auto-create a Damage entry for Admin review/pricing
          if (body.newDamages && body.newDamages !== "None") {
            try {
              const existingDamage = await Damage.findOne({ contractId: existingContract._id });
              if (!existingDamage) {
                const damageCount = await Damage.countDocuments();
                const damagePhotosList = Array.isArray(body.damagePhotos) && body.damagePhotos.length > 0
                  ? body.damagePhotos
                  : [];
                await Damage.create({
                  damageId: `DMG-${(damageCount + 1).toString().padStart(4, '0')}`,
                  unitId: existingContract.unitId,
                  contractId: existingContract._id,
                  description: body.newDamages,
                  cost: 0, // Admin sets the cost
                  status: "Pending",
                  photos: damagePhotosList,
                  reportedByRole: userRole || "driver",
                  reportedByName: userName || "Driver",
                  reportedDate: new Date(),
                });

                const vehicleForDamage = (existingContract.unitId as any)?.make ? `${(existingContract.unitId as any).make} ${(existingContract.unitId as any).model || ""}`.trim() : "Vehicle";
                await Notification.create({
                  title: "New Damage Reported",
                  message: `Driver recorded new damages for ${vehicleForDamage}: "${body.newDamages}". Admin evaluation needed.`,
                  type: "alert"
                });
              }
            } catch (dmgErr) {
              console.error("Failed to auto-create damage record:", dmgErr);
            }
          }
        } catch (inspErr) {
          console.error("Failed to generate inspections", inspErr);
        }
      }
    } catch (e) { console.error("Failed to log contract update", e); }

    // Ensure all affected vehicle statuses are in sync with current reality
    if (body.unitId && body.unitId.toString() !== existingContract.unitId?.toString()) {
      await syncUnitStatuses(existingContract.unitId);
      await syncUnitStatuses(body.unitId);
    } else if (existingContract.unitId) {
      await syncUnitStatuses(existingContract.unitId);
    }

    // Invalidate cached PDFs so changes to return details, client or photos are immediately reflected
    clearPdfCache(resolvedParams.id);
    clearConsentPdfCache(resolvedParams.id);
    if (updatedContract.contractNumber) {
      clearPdfCache(String(updatedContract.contractNumber));
      clearConsentPdfCache(String(updatedContract.contractNumber));
    }
    if (existingContract.contractNumber) {
      clearPdfCache(String(existingContract.contractNumber));
      clearConsentPdfCache(String(existingContract.contractNumber));
    }

    // Re-sync Tax Invoice + Deposit + Handover / Return Settlement ledger records idempotently
    try {
      const actor = typeof userName !== "undefined" ? userName : "System";
      await syncContractFinanceRecord(updatedContract, actor);
    } catch (finErr) {
      console.error("Contract update finance sync warning:", finErr);
    }

    return NextResponse.json(updatedContract, { status: 200 });
  } catch (error: any) {
    console.error("Error updating contract:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update contract" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const session = await getServerSession(authOptions);
    const userName = session?.user?.name || "System";
    const userRole = (session?.user as any)?.role || "admin";

    const resolvedParams = await params;
    const deletedContract = await Contract.findByIdAndDelete(resolvedParams.id);

    if (!deletedContract) {
      return NextResponse.json(
        { error: "Contract not found" },
        { status: 404 }
      );
    }

    // Delete associated damages and inspections
    await Damage.deleteMany({ contractId: resolvedParams.id });
    await Inspection.deleteMany({ contractId: resolvedParams.id });

    // Sync vehicle status after contract deletion
    if (deletedContract.unitId) {
      const hasPendingDamage = await Damage.findOne({
        unitId: deletedContract.unitId,
        status: "Pending",
      });
      if (hasPendingDamage) {
        await Unit.findByIdAndUpdate(deletedContract.unitId, {
          status: "Maintenance",
        });
      } else {
        await syncUnitStatuses(deletedContract.unitId);
      }
    }

    return NextResponse.json(
      { message: "Contract deleted successfully" },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error deleting contract:", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete contract" },
      { status: 500 }
    );
  }
}

// PATCH: Link a client to a Delivery contract (used by driver after registering client)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await connectDB();
    const resolvedParams = await params;
    const body = await request.json();

    const contract = await Contract.findById(resolvedParams.id);
    if (!contract) {
      return NextResponse.json({ error: "Contract not found" }, { status: 404 });
    }

    // Only allow linking client if none is set yet
    if (body.clientId) {
      const clientDoc = await Client.findById(body.clientId);
      if (!clientDoc) {
        return NextResponse.json({ error: "Client not found" }, { status: 404 });
      }
      contract.clientId = body.clientId;
    }

    await contract.save();

    try {
      const session = await getServerSession(authOptions);
      const userName = session?.user?.name || "Driver";
      const count = await Log.countDocuments();
      await Log.create({
        logId: `LOG-${(count + 1).toString().padStart(3, '0')}`,
        user: userName,
        role: "driver",
        action: "Client Linked to Contract",
        description: `Client was registered and linked to Delivery contract ${contract._id.toString().substring(0,8).toUpperCase()} by driver.`,
        type: "edit",
        ip: "127.0.0.1"
      });
      const vehicleForClientLink = (contract.unitId as any)?.make ? `${(contract.unitId as any).make} ${(contract.unitId as any).model || ""}`.trim() : "Vehicle";
      await Notification.create({
        title: "Client Registered by Driver",
        message: `Driver registered a new client and linked them to the booking for ${vehicleForClientLink}.`,
        type: "contract"
      });
    } catch (e) { console.error("Failed to log client link:", e); }

    contract.handoverEmailSent = Boolean(contract.handoverEmailSent || contract.handoverEmailSentAt);
    return NextResponse.json(contract, { status: 200 });
  } catch (error: any) {
    console.error("Error patching contract:", error);
    return NextResponse.json(
      { error: error.message || "Failed to patch contract" },
      { status: 500 }
    );
  }
}
