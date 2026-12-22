import { normalizeLookupDoc, normalizeLookupPhone } from "@/models/BlacklistEntry";
import { roundMoney } from "@/lib/finance-engine";

export interface ReadinessDocumentIssue {
  label: string;
  expiryDate: string;
  daysLeft: number;
  expired: boolean;
}

export interface ReadinessAlert {
  level: "block" | "warn";
  title: string;
  detail: string;
}

export interface ClientReadinessResult {
  status: "ready" | "warning" | "blocked";
  canRent: boolean;
  isBlacklisted: boolean;
  blacklistMatch: {
    _id?: string;
    reason: string;
    severity: "HardBlock" | "Warning";
    amountOwed: number;
    notes?: string;
    addedBy?: string;
    createdAt?: string | Date;
  } | null;
  documentIssues: ReadinessDocumentIssue[];
  unpaidInvoicesCount: number;
  unpaidBalance: number;
  unpaidTollsCount: number;
  unpaidTollsAmount: number;
  alerts: ReadinessAlert[];
}

function checkDateIssue(label: string, rawDate?: Date | string | null): ReadinessDocumentIssue | null {
  if (!rawDate) return null;
  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return null;
  const diffDays = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 30) {
    return {
      label,
      expiryDate: d.toLocaleDateString("en-GB"),
      daysLeft: diffDays,
      expired: diffDays < 0,
    };
  }
  return null;
}

/**
 * Evaluates whether a customer is ready to rent based on:
 * 1. Blacklist entries (by clientId, normalized phone, Emirates ID, Passport, or License) + Client.status
 * 2. Document expiry (Emirates ID, Passport, Driving License, Intl License, Visa)
 * 3. Unpaid Tax Invoices & Unpaid Tolls/Traffic Fines
 */
export function evaluateClientReadiness(params: {
  client: any;
  activeBlacklistEntries: any[];
  openInvoices: any[];
  unpaidTolls: any[];
}): ClientReadinessResult {
  const { client, activeBlacklistEntries = [], openInvoices = [], unpaidTolls = [] } = params;
  const alerts: ReadinessAlert[] = [];

  const clientIdStr = String(client?._id || client?.id || "");
  const clientPhone = normalizeLookupPhone(client?.phone);
  const clientIdDoc = normalizeLookupDoc(client?.idNumber);
  const clientPassport = normalizeLookupDoc(client?.passportNumber);
  const clientLicense = normalizeLookupDoc(client?.licenseNumber);

  // 1. Check Blacklist match across IDs, phone, or clientId
  const matchedEntry =
    activeBlacklistEntries.find((e: any) => {
      if (e.status !== "Active") return false;
      if (clientIdStr && e.clientId && String(e.clientId?._id || e.clientId) === clientIdStr) return true;
      if (clientPhone && e.normalizedPhone && e.normalizedPhone === clientPhone) return true;
      if (clientIdDoc && normalizeLookupDoc(e.idNumber) === clientIdDoc) return true;
      if (clientPassport && normalizeLookupDoc(e.passportNumber) === clientPassport) return true;
      if (clientLicense && normalizeLookupDoc(e.licenseNumber) === clientLicense) return true;
      return false;
    }) || null;

  const isBlacklisted = Boolean(matchedEntry || client?.status === "Blacklisted");
  const blacklistMatch = matchedEntry
    ? {
        _id: String(matchedEntry._id),
        reason: matchedEntry.reason || "Blacklisted",
        severity: (matchedEntry.severity === "Warning" ? "Warning" : "HardBlock") as "HardBlock" | "Warning",
        amountOwed: Number(matchedEntry.amountOwed || 0),
        notes: matchedEntry.notes || "",
        addedBy: matchedEntry.addedBy || "Admin",
        createdAt: matchedEntry.createdAt,
      }
    : client?.status === "Blacklisted"
    ? {
        reason: "Client marked Blacklisted",
        severity: "HardBlock" as const,
        amountOwed: 0,
        notes: "",
      }
    : null;

  if (blacklistMatch) {
    alerts.push({
      level: blacklistMatch.severity === "HardBlock" ? "block" : "warn",
      title:
        blacklistMatch.severity === "HardBlock"
          ? `Blacklisted Customer (${blacklistMatch.reason})`
          : `Blacklist Warning (${blacklistMatch.reason})`,
      detail: `${blacklistMatch.amountOwed > 0 ? `AED ${blacklistMatch.amountOwed.toLocaleString()} owed. ` : ""}${
        blacklistMatch.notes || "Review customer blacklist record before handing over any vehicle."
      }`,
    });
  }

  // 2. Document Validity Checks
  const documentIssues = [
    checkDateIssue("Emirates ID", client?.idExpiry),
    checkDateIssue("Passport", client?.passportExpiry),
    checkDateIssue("Driving License", client?.licenseExpiry),
    checkDateIssue("International License", client?.internationalLicenseExpiry),
    checkDateIssue("UAE Visa", client?.visaExpiry),
  ].filter((x): x is ReadinessDocumentIssue => Boolean(x));

  for (const doc of documentIssues) {
    alerts.push({
      level: doc.expired && doc.label === "Driving License" ? "block" : "warn",
      title: doc.expired ? `${doc.label} Expired` : `${doc.label} Expiring Soon`,
      detail: doc.expired
        ? `Expired on ${doc.expiryDate} (${Math.abs(doc.daysLeft)} day(s) ago).`
        : `Expires on ${doc.expiryDate} (in ${doc.daysLeft} day(s)).`,
    });
  }

  // 3. Unpaid Balance & Tolls/Fines
  const unpaidInvoices = openInvoices.filter(
    (inv: any) =>
      Number(inv.remainingAmount || 0) > 0 &&
      !["Cancelled", "WrittenOff", "Paid", "Overpaid"].includes(inv.status)
  );
  const unpaidBalance = roundMoney(
    unpaidInvoices.reduce((acc: number, inv: any) => acc + Number(inv.remainingAmount || 0), 0)
  );

  const openTolls = unpaidTolls.filter((t: any) =>
    ["PendingReview", "Unmatched", "Invoiced"].includes(t.customerBillingStatus)
  );
  const unpaidTollsAmount = roundMoney(
    openTolls.reduce((acc: number, t: any) => acc + Number(t.totalBilledAmount || 0), 0)
  );

  if (unpaidBalance > 0) {
    alerts.push({
      level: "warn",
      title: `Outstanding Balance: AED ${unpaidBalance.toLocaleString()}`,
      detail: `${unpaidInvoices.length} unpaid invoice(s) remaining on this customer's account.`,
    });
  }

  if (openTolls.length > 0) {
    alerts.push({
      level: "warn",
      title: `${openTolls.length} Unsettled Toll / Fine Record(s)`,
      detail: `AED ${unpaidTollsAmount.toLocaleString()} in RTA / Salik / Darb / Police charges pending.`,
    });
  }

  const hasBlock = alerts.some((a) => a.level === "block");
  const hasWarn = alerts.some((a) => a.level === "warn");

  return {
    status: hasBlock ? "blocked" : hasWarn ? "warning" : "ready",
    canRent: !hasBlock,
    isBlacklisted,
    blacklistMatch,
    documentIssues,
    unpaidInvoicesCount: unpaidInvoices.length,
    unpaidBalance,
    unpaidTollsCount: openTolls.length,
    unpaidTollsAmount,
    alerts,
  };
}
