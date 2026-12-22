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
  let seconds = 0;

  if (timeStr && typeof timeStr === "string") {
    const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
    if (m) {
      let h = parseInt(m[1], 10);
      const min = parseInt(m[2], 10);
      const sec = m[3] ? parseInt(m[3], 10) : 0;
      const ampm = m[4]?.toUpperCase();
      if (ampm === "PM" && h < 12) h += 12;
      if (ampm === "AM" && h === 12) h = 0;
      hours = h;
      minutes = min;
      seconds = sec;
    }
  }

  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return new Date(`${ymd}T${hh}:${mm}:${ss}+04:00`);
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

export interface ParseTollsOptions {
  authorityHint?: TrafficAuthority | "auto";
  fileName?: string;
}

export interface ParseTollsResult {
  rows: ParsedTollFineCsvRow[];
  detectedPortal: TrafficAuthority | "Mixed";
  headerRowIndex: number;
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

const SALIK_GATE_KEYWORDS = [
  "al barsha",
  "barsha",
  "al garhoud",
  "garhoud",
  "al maktoum",
  "maktoum",
  "al mamzar",
  "mamzar",
  "al safa",
  "safa",
  "business bay",
  "airport tunnel",
  "jebel ali",
  "البرشاء",
  "القرهود",
  "آل مكتوم",
  "الممزر",
  "الصفا",
  "الخليج التجاري",
  "نفق المطار",
  "جبل علي",
];

const DARB_GATE_KEYWORDS = [
  "sheikh zayed bridge",
  "sheikh khalifa bridge",
  "al maqta",
  "maqta",
  "mussafah",
  "musaffah",
  "جسر الشيخ زايد",
  "جسر الشيخ خليفة",
  "المقطع",
  "مصفح",
];

const MONTH_ABBR: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function toWesternDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) return val.toISOString();
  return toWesternDigits(String(val)).trim();
}

function normalizeHeaderKey(val: unknown): string {
  return cellToString(val)
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]/g, "");
}

function normalizeAuthorityStrict(raw: string): TrafficAuthority | null {
  const s = (raw || "").trim().toLowerCase();
  if (!s) return null;
  if (s.includes("salik") || s.includes("سالك")) return "Salik";
  if (s.includes("darb") || s.includes("درب")) return "Darb";
  if (s.includes("dubai police") || s.includes("شرطة دبي")) return "Dubai Police";
  if (s.includes("abu dhabi police") || s.includes("abu dhabi") || s.includes("أبوظبي") || s.includes("ابوظبي")) {
    return "Abu Dhabi Police";
  }
  if (s.includes("sharjah") || s.includes("الشارقة")) return "Sharjah Police";
  if (s.includes("ajman") || s.includes("عجمان")) return "Ajman Police";
  if (s.includes("parkin") || s.includes("باركن")) return "Parkin";
  if (s.includes("mawaqif") || s.includes("مواقف")) return "Mawaqif";
  if (s === "rta" || s.includes("rta") || s.includes("هيئة الطرق")) return "RTA";
  return VALID_AUTHORITIES.find((a) => a.toLowerCase() === s) || null;
}

function detectAuthorityFromGateOrText(text: string): TrafficAuthority | null {
  const s = (text || "").trim().toLowerCase();
  if (!s) return null;
  if (SALIK_GATE_KEYWORDS.some((kw) => s.includes(kw))) return "Salik";
  if (DARB_GATE_KEYWORDS.some((kw) => s.includes(kw))) return "Darb";
  if (s.includes("salik") || s.includes("سالك") || /\bslk[-_]/i.test(s)) return "Salik";
  if (s.includes("darb") || s.includes("درب") || /\bdrb[-_]/i.test(s)) return "Darb";
  if (s.includes("parkin") || s.includes("باركن")) return "Parkin";
  if (s.includes("mawaqif") || s.includes("مواقف")) return "Mawaqif";
  if (s.includes("dubai police") || s.includes("شرطة دبي")) return "Dubai Police";
  return null;
}

function inferCategory(rawCat: string, authority: TrafficAuthority, hintText = ""): TrafficCategory {
  const s = `${rawCat || ""} ${hintText || ""}`.trim().toLowerCase();
  if (s.includes("toll") || s.includes("salik") || s.includes("darb") || s.includes("عبور") || s.includes("بوابة")) {
    return "Toll";
  }
  if (s.includes("park") || s.includes("موقف") || s.includes("مواقف")) return "Parking";
  if (s.includes("fine") || s.includes("viol") || s.includes("ticket") || s.includes("مخالفة")) return "Fine";
  if (authority === "Salik" || authority === "Darb") return "Toll";
  if (authority === "Parkin" || authority === "Mawaqif") return "Parking";
  return "Fine";
}

function parseExcelSerialTime(val: unknown): string {
  if (typeof val === "number" && val >= 0 && val < 1) {
    const totalSeconds = Math.round(val * 86400);
    const hh = Math.floor(totalSeconds / 3600) % 24;
    const mm = Math.floor((totalSeconds % 3600) / 60);
    const ss = totalSeconds % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
  }
  return cellToString(val);
}

/**
 * Parses UAE portal dates/times (Excel serials, DD/MM/YYYY, DD-MMM-YYYY, YYYY-MM-DD, ISO)
 * preserving Asia/Dubai (+04:00) wall-clock accuracy.
 */
function parseUaeDateTime(dateRaw: unknown, timeRaw: unknown): Date {
  const timeStr = parseExcelSerialTime(timeRaw);

  // 1. Excel serial date (numeric days since 1899-12-30; preserves wall-clock Dubai time)
  if (typeof dateRaw === "number" && Number.isFinite(dateRaw) && dateRaw >= 20000 && dateRaw < 100000) {
    const wholeDays = Math.floor(dateRaw);
    const frac = dateRaw - wholeDays;
    const utcMs = Math.round((wholeDays - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    const ymd = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
      d.getUTCDate()
    ).padStart(2, "0")}`;

    if (timeStr) {
      return combineDubaiDateTime(ymd, timeStr);
    }
    if (frac > 0.00001) {
      return combineDubaiDateTime(ymd, parseExcelSerialTime(frac));
    }
    return combineDubaiDateTime(ymd, "12:00");
  }

  // 2. Native JS Date object
  if (dateRaw instanceof Date && !isNaN(dateRaw.getTime())) {
    if (timeStr) {
      return combineDubaiDateTime(dateRaw, timeStr);
    }
    return dateRaw;
  }

  const raw = cellToString(dateRaw);
  if (!raw) return new Date();

  // Numeric string Excel serial (e.g. "46357" or "46357.5")
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    return parseUaeDateTime(parseFloat(raw), timeRaw);
  }

  // 3. Explicit ISO with timezone offset or Z
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/i.test(raw)) {
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) return parsed;
  }

  // 4. YYYY-MM-DD or YYYY/MM/DD with optional inline time
  const ymdMatch = raw.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?))?$/i
  );
  if (ymdMatch) {
    const ymd = `${ymdMatch[1]}-${ymdMatch[2].padStart(2, "0")}-${ymdMatch[3].padStart(2, "0")}`;
    const effTime = timeStr || ymdMatch[4] || "";
    return combineDubaiDateTime(ymd, effTime || "12:00");
  }

  // 5. Standard UAE DD/MM/YYYY or DD-MM-YYYY (with optional inline time)
  const dmyMatch = raw.match(
    /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[T\s]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?))?$/i
  );
  if (dmyMatch) {
    let p1 = parseInt(dmyMatch[1], 10);
    let p2 = parseInt(dmyMatch[2], 10);
    let yr = parseInt(dmyMatch[3], 10);
    if (yr < 100) yr += 2000;
    // UAE uses DD/MM/YYYY; only swap if p2 > 12 and p1 <= 12 (explicit US export)
    let day = p1;
    let month = p2;
    if (p2 > 12 && p1 <= 12) {
      month = p1;
      day = p2;
    }
    const ymd = `${yr}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const effTime = timeStr || dmyMatch[4] || "";
    return combineDubaiDateTime(ymd, effTime || "12:00");
  }

  // 6. DD-MMM-YYYY or DD MMM YYYY (common in Salik Business statements, e.g. "01-Dec-2026")
  const dMonYMatch = raw.match(
    /^(\d{1,2})[\s/-]+([A-Za-z]{3,9})[\s/,-]+(\d{2,4})(?:[T\s]+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?))?$/i
  );
  if (dMonYMatch) {
    const day = parseInt(dMonYMatch[1], 10);
    const monKey = dMonYMatch[2].toLowerCase().slice(0, 4);
    const mon = MONTH_ABBR[monKey] || MONTH_ABBR[monKey.slice(0, 3)];
    let yr = parseInt(dMonYMatch[3], 10);
    if (yr < 100) yr += 2000;
    if (mon) {
      const ymd = `${yr}-${String(mon).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const effTime = timeStr || dMonYMatch[4] || "";
      return combineDubaiDateTime(ymd, effTime || "12:00");
    }
  }

  // 7. Generic fallback
  const fallback = new Date(timeStr ? `${raw} ${timeStr}` : raw);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

function parseAmountNumber(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.abs(val);
  const s = cellToString(val).replace(/,/g, "");
  const m = s.match(/-?\d+(?:\.\d+)?/);
  if (!m) return 0;
  const n = parseFloat(m[0]);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

function splitCsvLine(line: string, delimiter = ","): string[] {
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
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function detectHeaderRowIndex(tableRows: unknown[][]): number {
  const limit = Math.min(20, tableRows.length);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const row = tableRows[i];
    if (!Array.isArray(row) || row.length < 2) continue;
    const normCells = row.map(normalizeHeaderKey).filter(Boolean);
    if (normCells.length < 2) continue;

    let score = 0;
    if (
      normCells.some(
        (c) =>
          c.includes("plate") ||
          c.includes("لوحة") ||
          c.includes("رقمالمركبة")
      )
    ) {
      score += 4;
    }
    if (
      normCells.some(
        (c) =>
          c.includes("date") ||
          c.includes("datetime") ||
          c.includes("timestamp") ||
          c.includes("occurred") ||
          c.includes("تاريخ")
      )
    ) {
      score += 3;
    }
    if (
      normCells.some(
        (c) =>
          c.includes("amount") ||
          c.includes("fee") ||
          c.includes("cost") ||
          c.includes("tariff") ||
          c.includes("مبلغ") ||
          c.includes("رسوم")
      )
    ) {
      score += 2;
    }
    if (
      normCells.some(
        (c) =>
          c.includes("gate") ||
          c.includes("tagnumber") ||
          c.includes("ticket") ||
          c.includes("fine") ||
          c.includes("violation") ||
          c.includes("authority") ||
          c.includes("بوابة") ||
          c.includes("مخالفة")
      )
    ) {
      score += 2;
    }
    if (normCells.length >= 4) score += 1;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestScore >= 4 ? bestIdx : 0;
}

function findHeaderIndex(
  headers: string[],
  includeKeys: string[],
  excludeKeys: string[] = []
): number {
  for (const key of includeKeys) {
    const exact = headers.findIndex(
      (h) => h === key && !excludeKeys.some((ex) => h.includes(ex))
    );
    if (exact >= 0) return exact;
  }
  for (const key of includeKeys) {
    const partial = headers.findIndex(
      (h) => h.includes(key) && !excludeKeys.some((ex) => h.includes(ex))
    );
    if (partial >= 0) return partial;
  }
  return -1;
}

/**
 * Unified parser for 2D rows from Excel (.xlsx/.xls) or CSV exports from
 * Salik Business Portal, Darb Abu Dhabi, RTA Dubai, Dubai Police / EVG, and Parkin.
 */
export function parseTollsAndFinesTable(
  tableRows: unknown[][],
  options: ParseTollsOptions = {}
): ParseTollsResult {
  if (!Array.isArray(tableRows) || tableRows.length < 2) {
    return { rows: [], detectedPortal: "RTA", headerRowIndex: 0 };
  }

  const headerRowIndex = detectHeaderRowIndex(tableRows);
  const rawHeaders = (tableRows[headerRowIndex] || []).map(cellToString);
  const headers = rawHeaders.map(normalizeHeaderKey);

  // Collect text above header row (e.g. "Salik Business Portal - Trip Statement") for portal detection
  const preambleText = tableRows
    .slice(0, headerRowIndex)
    .flat()
    .map(cellToString)
    .filter(Boolean)
    .join(" ");

  // Column index mapping (carefully ordered to avoid collisions like Plate Source vs Fine Source)
  const idxAuth = findHeaderIndex(
    headers,
    [
      "authority",
      "finesource",
      "violationsource",
      "issuingauthority",
      "issuer",
      "provider",
      "الجهة",
      "مصدرالمخالفة",
      "source",
    ],
    ["platesource", "emirate", "datasource"]
  );
  const idxCat = findHeaderIndex(
    headers,
    ["category", "transactiontype", "recordtype", "type", "النوع", "الفئة"],
    ["platecategory", "vehicletype", "cartype", "plate"]
  );
  const idxTag = findHeaderIndex(headers, ["tagnumber", "tagno", "saliktag", "رقمالبطاقة"]);
  const idxRef = findHeaderIndex(
    headers,
    [
      "transactionid",
      "ticketnumber",
      "ticketno",
      "finenumber",
      "fineno",
      "fineid",
      "tripid",
      "tripnumber",
      "tripref",
      "reference",
      "refno",
      "ref",
      "ticket",
      "trip",
      "رقمالمعاملة",
      "رقمالمخالفة",
      "المرجع",
    ],
    ["platenumber", "tagnumber", "accountnumber", "filenumber", "tripdate", "triptime", "ticketdate", "tickettime"]
  );
  const idxPlateCode = findHeaderIndex(
    headers,
    ["platecode", "platecategory", "categorycode", "رمز", "رمزاللوحة", "فئةاللوحة", "code"],
    ["postalcode", "countrycode", "violationcode", "offencecode", "branchcode", "establishmentcode"]
  );
  const idxPlate = findHeaderIndex(
    headers,
    ["platenumber", "plateno", "vehicleplate", "plate", "رقماللوحة", "اللوحة", "رقمالمركبة"],
    ["platecode", "platesource", "platecategory", "platecolor", "plateemirate"]
  );
  const idxDate = findHeaderIndex(
    headers,
    [
      "tripdate",
      "finedate",
      "ticketdate",
      "transactiondate",
      "violationdate",
      "occurredat",
      "datetime",
      "timestamp",
      "date",
      "تاريخالعبور",
      "تاريخالمخالفة",
      "التاريخ",
      "postingdate",
    ],
    ["duedate", "expirydate", "exportdate", "printdate"]
  );
  const idxTime = findHeaderIndex(
    headers,
    [
      "triptime",
      "finetime",
      "tickettime",
      "transactiontime",
      "occurredtime",
      "violationtime",
      "time",
      "الوقت",
      "وقتالمخالفة",
      "وقتالعبور",
    ],
    ["datetime", "timestamp"]
  );
  const idxLoc = findHeaderIndex(
    headers,
    ["tollgate", "gatename", "gate", "location", "place", "street", "road", "البوابة", "الموقع", "الشارع"],
    []
  );
  const idxDir = findHeaderIndex(headers, ["direction", "الاتجاه"], []);
  const idxOff = findHeaderIndex(
    headers,
    [
      "offence",
      "offense",
      "violationdetails",
      "violationdescription",
      "violation",
      "description",
      "reason",
      "details",
      "title",
      "المخالفة",
      "الوصف",
      "البيان",
    ],
    ["violationdate", "violationtime", "violationnumber", "violationsource", "violationcode"]
  );
  const idxKnow = findHeaderIndex(
    headers,
    ["knowledgefee", "knowledge", "innovationfee", "innovation", "رسومالمعرفة", "المعرفة", "الابتكار"],
    []
  );
  const idxFineAmt = findHeaderIndex(
    headers,
    [
      "fineamount",
      "baseamount",
      "tollamount",
      "tollfee",
      "amountaed",
      "amount",
      "feeaed",
      "fee",
      "tariff",
      "cost",
      "المبلغ",
      "قيمةالمخالفة",
      "الرسوم",
    ],
    ["totalamount", "knowledge", "innovation", "admin", "vat", "discount", "balance", "netamount"]
  );
  const idxTotalAmt = findHeaderIndex(
    headers,
    ["totalamount", "totalaed", "total", "netamount", "payable", "الإجمالي", "المجموع"],
    ["discount", "vat"]
  );
  const idxStat = findHeaderIndex(
    headers,
    ["paymentstatus", "finestatus", "status", "paid", "الحالة"],
    []
  );

  // Sheet-level portal inference (from user hint, filename, preamble banner, or characteristic headers)
  const explicitHint =
    options.authorityHint && options.authorityHint !== "auto" ? options.authorityHint : null;

  let sheetInferredAuthority: TrafficAuthority | null = null;
  const sheetContextText = `${options.fileName || ""} ${preambleText}`;
  sheetInferredAuthority = detectAuthorityFromGateOrText(sheetContextText) || normalizeAuthorityStrict(sheetContextText);

  if (!sheetInferredAuthority) {
    if (idxTag >= 0 || headers.some((h) => h.includes("salik"))) {
      sheetInferredAuthority = "Salik";
    } else if (headers.some((h) => h.includes("darb"))) {
      sheetInferredAuthority = "Darb";
    } else if (headers.some((h) => h === "tollgate" || h === "gatename" || h === "بوابة")) {
      sheetInferredAuthority = "Salik";
    }
  }

  const rows: ParsedTollFineCsvRow[] = [];
  const authoritySet = new Set<TrafficAuthority>();

  for (let i = headerRowIndex + 1; i < tableRows.length; i++) {
    const cells = tableRows[i];
    if (!Array.isArray(cells) || cells.length < 2) continue;

    const getRaw = (idx: number) => (idx >= 0 && idx < cells.length ? cells[idx] : "");
    const get = (idx: number) => cellToString(getRaw(idx));

    const plateMain = get(idxPlate);
    const plateCode = idxPlateCode >= 0 && idxPlateCode !== idxPlate ? get(idxPlateCode) : "";

    let plateNumber = plateMain;
    if (plateCode && plateMain) {
      const normCode = plateCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const normMain = plateMain.toUpperCase().replace(/[^A-Z0-9]/g, "");
      plateNumber =
        normCode && !normMain.startsWith(normCode) ? `${plateCode} ${plateMain}` : plateMain;
    } else if (!plateNumber && plateCode) {
      plateNumber = plateCode;
    }

    // Skip blank or footer summary rows ("Total", "Grand Total", etc.) that have no numeric plate
    if (!plateNumber || !/\d/.test(plateNumber)) continue;
    if (/^(total|grand\s*total|summary|المجموع|الإجمالي)/i.test(plateNumber)) continue;

    const locBase = get(idxLoc);
    const dirStr = get(idxDir);
    const locationCombined = locBase && dirStr ? `${locBase} (${dirStr})` : locBase;
    const offStr = get(idxOff);
    const refStr = get(idxRef);
    const authCell = get(idxAuth);

    // Determine Authority with strict priority:
    // 1. Explicit Authority / Fine Source cell
    // 2. Gate name / row text signals (Salik gates vs Darb bridges vs Dubai Police)
    // 3. Explicit modal hint
    // 4. Sheet-level inferred portal (filename / banner / Tag Number column)
    // 5. Fallback RTA
    const authority: TrafficAuthority =
      normalizeAuthorityStrict(authCell) ||
      detectAuthorityFromGateOrText(`${locationCombined} ${offStr} ${refStr}`) ||
      explicitHint ||
      sheetInferredAuthority ||
      "RTA";

    authoritySet.add(authority);

    const category = inferCategory(get(idxCat), authority, `${locationCombined} ${offStr}`);
    const occurredAt = parseUaeDateTime(getRaw(idxDate), idxTime >= 0 && idxTime !== idxDate ? getRaw(idxTime) : "");

    const rawKnowledge = idxKnow >= 0 ? parseAmountNumber(getRaw(idxKnow)) : 0;
    const rawFineAmt = idxFineAmt >= 0 ? parseAmountNumber(getRaw(idxFineAmt)) : 0;
    const rawTotalAmt = idxTotalAmt >= 0 ? parseAmountNumber(getRaw(idxTotalAmt)) : 0;

    let baseAmount = 0;
    let knowledgeFee = rawKnowledge;
    if (idxFineAmt >= 0 && rawFineAmt > 0) {
      baseAmount = rawFineAmt;
    } else if (idxTotalAmt >= 0 && rawTotalAmt > 0) {
      if (knowledgeFee > 0 && rawTotalAmt >= knowledgeFee) {
        baseAmount = roundCurrency(rawTotalAmt - knowledgeFee);
      } else {
        baseAmount = rawTotalAmt;
      }
    } else {
      baseAmount = rawFineAmt;
    }

    const rawStatus = get(idxStat).toLowerCase();
    const authorityStatus: "Unpaid" | "Paid" =
      rawStatus === "paid" || rawStatus.includes("مدفوع") || rawStatus.includes("settled")
        ? "Paid"
        : "Unpaid";

    const externalRef =
      refStr ||
      `${authority.replace(/\s+/g, "").toUpperCase()}-${normalizePlate(plateNumber)}-${occurredAt.getTime()}`;

    rows.push({
      authority,
      category,
      externalRef,
      plateNumber,
      occurredAt,
      locationOrGate: locationCombined || (category === "Toll" ? "Gate Crossing" : "Dubai"),
      offenceTitle:
        offStr ||
        (category === "Toll" ? `${authority} Toll Crossing` : "Traffic Violation"),
      baseAmount: Math.max(0, roundCurrency(baseAmount)),
      knowledgeFee: Math.max(0, roundCurrency(knowledgeFee)),
      authorityStatus,
      rawPayload: Object.fromEntries(
        rawHeaders.map((h, idx) => [h || `col_${idx}`, cellToString(cells[idx])])
      ),
    });
  }

  const detectedPortal: TrafficAuthority | "Mixed" =
    authoritySet.size === 1
      ? Array.from(authoritySet)[0]
      : authoritySet.size > 1
      ? "Mixed"
      : explicitHint || sheetInferredAuthority || "RTA";

  return { rows, detectedPortal, headerRowIndex };
}

/**
 * Parses CSV exports from RTA / Salik / Darb / Dubai Police portals into normalized records + portal metadata.
 */
export function parseTollsAndFinesCsvWithMeta(
  csvText: string,
  options: ParseTollsOptions = {}
): ParseTollsResult {
  const lines = String(csvText || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { rows: [], detectedPortal: "RTA", headerRowIndex: 0 };
  }

  // Auto-detect delimiter (comma vs semicolon in some localized Excel CSV saves)
  const sampleLine = lines.find((l) => l.includes(",") || l.includes(";")) || lines[0];
  const delimiter = !sampleLine.includes(",") && sampleLine.includes(";") ? ";" : ",";
  const tableRows = lines.map((line) => splitCsvLine(line, delimiter));
  return parseTollsAndFinesTable(tableRows, options);
}

/**
 * Backward-compatible CSV helper returning only parsed rows.
 */
export function parseTollsAndFinesCsv(
  csvText: string,
  options: ParseTollsOptions = {}
): ParsedTollFineCsvRow[] {
  return parseTollsAndFinesCsvWithMeta(csvText, options).rows;
}
