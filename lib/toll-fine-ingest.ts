import { Unit } from "@/models/Unit";
import { Contract } from "@/models/Contract";
import { Notification } from "@/models/Notification";
import { TollAndFineTransaction, TrafficAuthority, TrafficCategory } from "@/models/TollAndFineTransaction";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import {
  computeTollOrFineCharge,
  findMatchingUnitAndContract,
  normalizePlate,
} from "@/lib/toll-fine-matcher";

export interface IncomingTollFineInput {
  authority: TrafficAuthority;
  category: TrafficCategory;
  externalRef: string;
  plateNumber: string;
  occurredAt: Date | string;
  locationOrGate?: string;
  offenceTitle?: string;
  baseAmount: number;
  knowledgeFee?: number;
  authorityStatus?: "Unpaid" | "Paid";
  notes?: string;
  rawPayload?: Record<string, any>;
}

/**
 * Shared ingestion helper: deduplicates on { authority, externalRef }, computes pricing rules + VAT,
 * matches against fleet units and hour-level contracts, and raises Post-Return NEW alerts.
 */
export async function ingestTollAndFineRecords(items: IncomingTollFineInput[]) {
  if (!items || items.length === 0) {
    return { inserted: 0, skippedDuplicates: 0, matchedCount: 0, postReturnNewCount: 0, records: [] as any[] };
  }

  const [units, contracts, settings] = await Promise.all([
    Unit.find({}).select("_id make model plate").lean(),
    Contract.find({ status: { $ne: "Cancelled" } })
      .select("_id contractNumber unitId clientId startDate endDate checkoutTime checkinTime deliveredAt returnedAt deliveryStatus status personalizedPersonName")
      .lean(),
    getOrCreateFinanceSettings(),
  ]);

  let inserted = 0;
  let skippedDuplicates = 0;
  let matchedCount = 0;
  let postReturnNewCount = 0;
  const records: any[] = [];

  for (const item of items) {
    const extRef = String(item.externalRef || "").trim();
    const authority = item.authority || "RTA";
    if (!extRef) continue;

    const existing = await TollAndFineTransaction.findOne({ authority, externalRef: extRef }).lean();
    if (existing) {
      skippedDuplicates++;
      continue;
    }

    const occurredDate = new Date(item.occurredAt);
    const match = findMatchingUnitAndContract(item.plateNumber, occurredDate, units, contracts);

    const pricing = computeTollOrFineCharge({
      authority,
      category: item.category,
      baseAmount: Number(item.baseAmount || 0),
      knowledgeFee: Number(item.knowledgeFee || 0),
      settings,
    });

    const isMatchedContract = Boolean(match.contract);
    const billingStatus = isMatchedContract ? "PendingReview" : "Unmatched";

    const doc = await TollAndFineTransaction.create({
      authority,
      category: item.category,
      externalRef: extRef,
      plateNumber: item.plateNumber,
      normalizedPlate: normalizePlate(item.plateNumber),
      occurredAt: isNaN(occurredDate.getTime()) ? new Date() : occurredDate,
      locationOrGate: item.locationOrGate || "",
      offenceTitle: item.offenceTitle || "",
      baseAmount: pricing.baseAmount,
      knowledgeFee: pricing.knowledgeFee,
      adminFee: pricing.adminFee,
      vatAmount: pricing.vatAmount,
      totalBilledAmount: pricing.totalBilledAmount,
      authorityStatus: item.authorityStatus || "Unpaid",
      customerBillingStatus: billingStatus,
      unitId: match.unit?._id,
      contractId: match.contract?._id,
      clientId: match.contract?.clientId,
      isPostReturnNew: match.isPostReturnNew,
      cameInAt: new Date(),
      notes: item.notes || "",
      rawPayload: item.rawPayload,
    });

    inserted++;
    if (isMatchedContract) matchedCount++;
    if (match.isPostReturnNew) postReturnNewCount++;
    records.push(doc);
  }

  if (postReturnNewCount > 0) {
    await Notification.create({
      title: `New Post-Return Tolls/Fines Detected (${postReturnNewCount})`,
      message: `${postReturnNewCount} toll/traffic fine record(s) matched already-returned contracts and require billing review.`,
      type: "alert",
    });
  }

  return { inserted, skippedDuplicates, matchedCount, postReturnNewCount, records };
}
