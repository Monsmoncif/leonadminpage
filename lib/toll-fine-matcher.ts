import { formatDateToInput } from "@/lib/date-utils";
import type { IFinanceSettings, ITollPricingRule } from "@/models/FinanceSettings";
import type { TrafficAuthority, TrafficCategory } from "@/models/TollAndFineTransaction";

export function normalizePlate(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  return raw
    .toUpperCase()
    .replace(/\b(DXB|DUBAI|AUH|SHJ|AJM|RAK|UAQ|FUJ|UAE)\b/g, "")
    .replace(/[^A-Z0-9]/g, "")
    .trim();
}

export function platesMatch(unitPlate?: string | null, eventPlate?: string | null): boolean {
  const a = normalizePlate(unitPlate);
  const b = normalizePlate(eventPlate);
  if (!a || !b) return false;
  if (a === b) return true;
  // Handle emirate prefix/code variations where one plate omits leading letters/digits only when >= 4 chars
  return (a.length >= 4 && b.endsWith(a)) || (b.length >= 4 && a.endsWith(b));
}

/**
 * Combines a canonical calendar date and a 12h/24h time string in Asia/Dubai (+04:00) into a UTC Date.
 */
export function combineDubaiDateTime(dateInput: Date | string, timeStr?: string, defaultHour = 0, defaultMin = 0): Date {
  const ymd = formatDateToInput(dateInput);
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    return new Date(dateInput);
  }
  let hours = defaultHour;
  let minutes = defaultMin;

  if (timeStr && typeof timeStr === "string") {
    const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (m) {
      let h = parseInt(m[1], 10);
      const min = parseInt(m[2], 10);
      const ampm = m[3]?.toUpperCase();
      if (ampm === "PM" && h < 12) h += 12;
      if (ampm === "AM" && h === 12) h = 0;
      hours = h;
      minutes = min;
    }
  }

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  return new Date(`${ymd}T${hh}:${mm}:00+04:00`);
}

export interface ContractRentalWindow {
  startUtc: Date;
  endUtc: Date;
  isClosedOrReturned: boolean;
}

export function getContractRentalWindow(contract: any): ContractRentalWindow | null {
  if (!contract || !contract.startDate) return null;

  const isClosedOrReturned = Boolean(
    contract.status === "Completed" ||
      contract.deliveryStatus === "Returned" ||
      contract.returnedAt
  );

  // Prefer actual handover timestamp if available and consistent, else startDate + checkoutTime
  const startBySchedule = combineDubaiDateTime(
    contract.startDate,
    contract.checkoutTime || "08:00 AM",
    8,
    0
  );
  const startUtc =
    contract.deliveredAt && !isNaN(new Date(contract.deliveredAt).getTime())
      ? new Date(Math.min(startBySchedule.getTime(), new Date(contract.deliveredAt).getTime()))
      : startBySchedule;

  let endUtc: Date;
  if (contract.returnedAt && !isNaN(new Date(contract.returnedAt).getTime())) {
    endUtc = new Date(contract.returnedAt);
  } else if (contract.endDate) {
    endUtc = combineDubaiDateTime(
      contract.endDate,
      contract.checkinTime || "23:59",
      23,
      59
    );
    // If vehicle is still actively out past expected endDate, match tolls/fines up to now
    if (!isClosedOrReturned && contract.status === "Active" && endUtc.getTime() < Date.now()) {
      endUtc = new Date();
    }
  } else {
    endUtc = new Date();
  }

  return { startUtc, endUtc, isClosedOrReturned };
}

/**
 * Matches an incoming violation/toll against fleet units and contracts by normalized plate and exact UAE timestamp.
 */
export function findMatchingUnitAndContract(
  plateNumber: string,
  occurredAt: Date | string,
  units: any[],
  contracts: any[]
): {
  unit: any | null;
  contract: any | null;
  isPostReturnNew: boolean;
} {
  const unit = units.find((u) => platesMatch(u.plate, plateNumber)) || null;
  if (!unit) {
    return { unit: null, contract: null, isPostReturnNew: false };
  }

  const eventTs = new Date(occurredAt).getTime();
  if (isNaN(eventTs)) {
    return { unit, contract: null, isPostReturnNew: false };
  }

  const unitIdStr = String(unit._id || unit.id);
  const candidates = contracts
    .filter((c) => {
      if (c.status === "Cancelled") return false;
      const cUnitId = String(c.unitId?._id || c.unitId?.id || c.unitId || "");
      if (cUnitId !== unitIdStr) return false;
      // Only match contracts that were actually handed over / active / completed (ignore unhanded Drafts)
      const wasDelivered = Boolean(
        c.status === "Active" ||
          c.status === "Completed" ||
          c.deliveryStatus === "Delivered" ||
          c.deliveryStatus === "Returned" ||
          c.deliveredAt ||
          c.returnedAt
      );
      return wasDelivered;
    })
    .map((c) => ({ contract: c, window: getContractRentalWindow(c) }))
    .filter(
      (entry): entry is { contract: any; window: ContractRentalWindow } =>
        Boolean(entry.window)
    )
    .filter(
      ({ window }) =>
        eventTs >= window.startUtc.getTime() && eventTs <= window.endUtc.getTime()
    )
    // Prefer tightest matching window or most recent handover if boundaries touch
    .sort((a, b) => b.window.startUtc.getTime() - a.window.startUtc.getTime());

  const best = candidates[0] || null;
  if (!best) {
    return { unit, contract: null, isPostReturnNew: false };
  }

  return {
    unit,
    contract: best.contract,
    isPostReturnNew: best.window.isClosedOrReturned,
  };
}

export function roundCurrency(val: number): number {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

export function computeTollOrFineCharge(params: {
  authority: TrafficAuthority;
  category: TrafficCategory;
  baseAmount: number;
  knowledgeFee?: number;
  settings: Partial<IFinanceSettings>;
}) {
  const { authority, category, baseAmount, knowledgeFee = 0, settings } = params;
  const vatRate = settings.vatEnabled !== false ? Number(settings.vatRate ?? 5) : 0;

  let rule: ITollPricingRule | undefined;
  if (authority === "Salik") rule = settings.salikRule;
  else if (authority === "Darb") rule = settings.darbRule;
  else if (category === "Parking") rule = settings.parkingRule;
  else rule = settings.finesRule;

  const mode = rule?.mode || "AtCost";
  const configuredFee = Number(rule?.fixedOrAdminFee || 0);
  const applyVatOnFee = Boolean(rule?.applyVatOnFee);

  const cleanBase = roundCurrency(Math.max(0, Number(baseAmount) || 0));
  const cleanKnowledge = roundCurrency(Math.max(0, Number(knowledgeFee) || 0));

  let adminFee = 0;
  let effectiveBase = cleanBase;
  if (mode === "Fixed" && configuredFee > 0) {
    effectiveBase = roundCurrency(configuredFee);
  } else if (mode === "CostPlusFee" && configuredFee > 0) {
    adminFee = roundCurrency(configuredFee);
  }

  // UAE VAT: Official government fine / toll pass-through amounts are 0% VAT;
  // only the company's service/admin fee (or fixed crossing markup) carries 5% VAT when enabled.
  let vatAmount = 0;
  if (vatRate > 0 && applyVatOnFee) {
    if (mode === "Fixed" && category === "Toll") {
      vatAmount = roundCurrency(((effectiveBase - cleanBase > 0 ? effectiveBase - cleanBase : effectiveBase) * vatRate) / 100);
    } else if (adminFee > 0) {
      vatAmount = roundCurrency((adminFee * vatRate) / 100);
    }
  }

  const totalBilledAmount = roundCurrency(effectiveBase + cleanKnowledge + adminFee + vatAmount);

  return {
    baseAmount: effectiveBase,
    knowledgeFee: cleanKnowledge,
    adminFee,
    vatAmount,
    totalBilledAmount,
  };
}

export interface ParsedTollFineCsvRow {
  authority: TrafficAuthority;
  category: TrafficCategory;
  externalRef: string;
  plateNumber: string;
  occurredAt: Date;
  locationOrGate: string;
  offenceTitle: string;
  baseAmount: number;
  knowledgeFee: number;
  authorityStatus: "Unpaid" | "Paid";
  rawPayload: Record<string, any>;
}

const VALID_AUTHORITIES: TrafficAuthority[] = [
  "RTA",
  "Dubai Police",
  "Abu Dhabi Police",
  "Sharjah Police",
  "Ajman Police",
  "Salik",
  "Darb",
  "Parkin",
  "Mawaqif",
];

function normalizeAuthority(raw: string): TrafficAuthority {
  const s = (raw || "").trim().toLowerCase();
  if (s.includes("salik") || s.includes("سالك")) return "Salik";
  if (s.includes("darb") || s.includes("درب")) return "Darb";
  if (s.includes("dubai police") || s.includes("شرطة دبي")) return "Dubai Police";
  if (s.includes("abu dhabi") || s.includes("أبوظبي")) return "Abu Dhabi Police";
  if (s.includes("sharjah") || s.includes("الشارقة")) return "Sharjah Police";
  if (s.includes("ajman") || s.includes("عجمان")) return "Ajman Police";
  if (s.includes("parkin")) return "Parkin";
  if (s.includes("mawaqif") || s.includes("مواقف")) return "Mawaqif";
  if (s.includes("rta")) return "RTA";
  return VALID_AUTHORITIES.find((a) => a.toLowerCase() === s) || "RTA";
}

function inferCategory(rawCat: string, authority: TrafficAuthority): TrafficCategory {
  const s = (rawCat || "").trim().toLowerCase();
  if (s.includes("toll") || s.includes("salik") || s.includes("darb")) return "Toll";
  if (s.includes("park")) return "Parking";
  if (s.includes("fine") || s.includes("viol")) return "Fine";
  if (authority === "Salik" || authority === "Darb") return "Toll";
  if (authority === "Parkin" || authority === "Mawaqif") return "Parking";
  return "Fine";
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parses CSV exports from RTA / Salik / Darb / Dubai Police portals into normalized records.
 */
export function parseTollsAndFinesCsv(csvText: string): ParsedTollFineCsvRow[] {
  const lines = String(csvText || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const colIndex = (...keys: string[]) => headers.findIndex((h) => keys.some((k) => h.includes(k)));

  const idxAuth = colIndex("authority", "source", "provider");
  const idxCat = colIndex("category", "type");
  const idxRef = colIndex("ticket", "trip", "reference", "ref", "fineid", "number");
  const idxPlate = colIndex("plate", "vehicleplate", "plateno");
  const idxDate = colIndex("date", "occurred", "datetime", "timestamp", "time");
  const idxTime = headers.findIndex((h) => h === "time" || h === "occurredtime");
  const idxLoc = colIndex("location", "gate", "place", "street");
  const idxOff = colIndex("offence", "violation", "description", "reason", "title");
  const idxAmt = colIndex("amount", "fineamount", "fee", "cost");
  const idxKnow = colIndex("knowledge", "innovation");
  const idxStat = colIndex("status", "paid");

  const rows: ParsedTollFineCsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    if (cells.length < 2) continue;

    const get = (idx: number) => (idx >= 0 && idx < cells.length ? cells[idx] : "");
    const plateNumber = get(idxPlate);
    if (!plateNumber) continue;

    const authority = normalizeAuthority(get(idxAuth));
    const category = inferCategory(get(idxCat), authority);
    const datePart = get(idxDate);
    const timePart = idxTime >= 0 && idxTime !== idxDate ? get(idxTime) : "";

    let occurredAt = new Date();
    if (datePart) {
      if (timePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
        occurredAt = combineDubaiDateTime(datePart, timePart);
      } else {
        const parsed = new Date(timePart ? `${datePart} ${timePart}` : datePart);
        if (!isNaN(parsed.getTime())) occurredAt = parsed;
      }
    }

    const rawAmount = parseFloat((get(idxAmt) || "0").replace(/[^0-9.-]/g, "")) || 0;
    const rawKnowledge = parseFloat((get(idxKnow) || "0").replace(/[^0-9.-]/g, "")) || 0;
    const rawStatus = get(idxStat).toLowerCase();
    const authorityStatus: "Unpaid" | "Paid" = rawStatus === "paid" ? "Paid" : "Unpaid";
    const externalRef =
      get(idxRef) || `${authority.replace(/\s+/g, "").toUpperCase()}-${normalizePlate(plateNumber)}-${occurredAt.getTime()}`;

    rows.push({
      authority,
      category,
      externalRef,
      plateNumber,
      occurredAt,
      locationOrGate: get(idxLoc) || (category === "Toll" ? "Gate Crossing" : "Dubai"),
      offenceTitle: get(idxOff) || (category === "Toll" ? `${authority} Toll Crossing` : "Traffic Violation"),
      baseAmount: Math.max(0, rawAmount),
      knowledgeFee: Math.max(0, rawKnowledge),
      authorityStatus,
      rawPayload: Object.fromEntries(headers.map((h, idx) => [h || `col_${idx}`, cells[idx] ?? ""])),
    });
  }

  return rows;
}
