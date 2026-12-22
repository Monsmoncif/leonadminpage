import { Contract } from "@/models/Contract";
import { Unit } from "@/models/Unit";
import { FinanceSettings, getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import { ingestTollAndFineRecords, IncomingTollFineInput } from "@/lib/toll-fine-ingest";
import { billMatchedTollsAndFines } from "@/lib/toll-fine-billing";
import { getIntegrationStatusSummary } from "@/lib/payment-gateway";

export interface PortalSyncReport {
  portal: string;
  key: "rta_tars" | "salik" | "darb" | "dubai_police";
  status: string;
  fetched: number;
}

export function hasAnyConfiguredPortalApi(): boolean {
  return Boolean(
    (process.env.RTA_TARS_BASE_URL?.trim() && process.env.RTA_TARS_API_KEY?.trim()) ||
      (process.env.SALIK_API_BASE_URL?.trim() &&
        (process.env.SALIK_API_KEY?.trim() || process.env.SALIK_ACCOUNT_TOKEN?.trim())) ||
      (process.env.DARB_API_BASE_URL?.trim() && process.env.DARB_API_KEY?.trim()) ||
      (process.env.DUBAI_POLICE_API_BASE_URL?.trim() && process.env.DUBAI_POLICE_API_KEY?.trim())
  );
}

/**
 * Automated UAE Government Authority Sync Engine (used by both manual "Sync APIs" button and background cron).
 * - Polls RTA TARS (with Client ID, Branch Code, Employee DID headers) and any other configured live portal API.
 * - Matches records to vehicles & hour-accurate contracts, deduplicates, computes UAE VAT/Knowledge Fee,
 *   and optionally auto-invoices + notifies clients when `autoInvoiceOnSync` is enabled in FinanceSettings.
 */
export async function syncConfiguredPortals(options?: {
  provider?: string;
  mode?: string;
  triggeredBy?: string;
}) {
  const provider = String(options?.provider || "all");
  const mode = String(options?.mode || "");
  const triggeredBy = options?.triggeredBy || "System Auto-Sync";

  const [settings, integrationStatus] = await Promise.all([
    getOrCreateFinanceSettings(),
    Promise.resolve(getIntegrationStatusSummary()),
  ]);

  const liveItems: IncomingTollFineInput[] = [];
  const portalReports: PortalSyncReport[] = [];
  const syncedTimestamps: Record<string, Date> = {};

  const checkPortal = async (params: {
    key: "rta_tars" | "salik" | "darb" | "dubai_police";
    label: string;
    baseUrlEnv?: string;
    tokenEnv?: string;
    pathEnv?: string;
    extraHeaders?: Record<string, string>;
    lastSyncField: "lastRtaSyncAt" | "lastSalikSyncAt" | "lastDarbSyncAt" | "lastPoliceSyncAt";
  }) => {
    if (provider !== "all" && provider !== params.key) return;
    if (!params.baseUrlEnv?.trim() || !params.tokenEnv?.trim()) {
      portalReports.push({
        portal: params.label,
        key: params.key,
        status:
          params.key === "rta_tars"
            ? "ready_for_keys (add RTA_TARS_* in .env for automatic sync)"
            : "excel_import_active (no API key configured)",
        fetched: 0,
      });
      return;
    }

    try {
      const endpointPath = (params.pathEnv || "/transactions").trim();
      const normalizedPath = endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`;
      const url = `${params.baseUrlEnv.replace(/\/+$/, "")}${normalizedPath}`;

      const headers: Record<string, string> = {
        Authorization: `Bearer ${params.tokenEnv.trim()}`,
        Accept: "application/json",
        ...(params.extraHeaders || {}),
      };

      const res = await fetch(url, { headers });
      if (!res.ok) {
        portalReports.push({
          portal: params.label,
          key: params.key,
          status: `HTTP ${res.status}`,
          fetched: 0,
        });
        return;
      }

      const payload = await res.json().catch(() => ({}));
      const rows = Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload?.items)
        ? payload.items
        : Array.isArray(payload?.fines)
        ? payload.fines
        : Array.isArray(payload)
        ? payload
        : [];

      for (const r of rows) {
        const plateVal = r.plateNumber || r.plate || (r.plateCode && r.plateNo ? `${r.plateCode} ${r.plateNo}` : "");
        if (!plateVal) continue;
        liveItems.push({
          authority: params.label.includes("Salik")
            ? "Salik"
            : params.label.includes("Darb")
            ? "Darb"
            : params.label.includes("Police")
            ? "Dubai Police"
            : "RTA",
          category: params.label.includes("Salik") || params.label.includes("Darb") ? "Toll" : "Fine",
          externalRef: String(
            r.reference ||
              r.ticketNumber ||
              r.fineNumber ||
              r.tripId ||
              r.transactionId ||
              `${params.key}-${Date.now()}-${Math.random()}`
          ),
          plateNumber: String(plateVal),
          occurredAt: r.occurredAt || r.fineDate || r.tripDate || r.date || new Date(),
          locationOrGate: String(r.location || r.gateName || r.tollGate || ""),
          offenceTitle: String(r.description || r.violationDetails || r.violationName || `${params.label} Charge`),
          baseAmount: Number(r.fineAmount ?? r.amount ?? 0),
          knowledgeFee: Number(r.knowledgeFee ?? 0),
          rawPayload: r,
        });
      }

      syncedTimestamps[params.lastSyncField] = new Date();
      portalReports.push({
        portal: params.label,
        key: params.key,
        status: "synced",
        fetched: rows.length,
      });
    } catch (err: any) {
      portalReports.push({
        portal: params.label,
        key: params.key,
        status: `error: ${err?.message || "request failed"}`,
        fetched: 0,
      });
    }
  };

  const rtaHeaders: Record<string, string> = {};
  if (process.env.RTA_TARS_CLIENT_ID?.trim()) {
    rtaHeaders["X-Client-Id"] = process.env.RTA_TARS_CLIENT_ID.trim();
  }
  if (settings?.rtaTarsBranchCode?.trim()) {
    rtaHeaders["X-Branch-Code"] = settings.rtaTarsBranchCode.trim();
  }
  if (settings?.rtaTarsEmployeeDid?.trim()) {
    rtaHeaders["X-Employee-DID"] = settings.rtaTarsEmployeeDid.trim();
  }

  await Promise.all([
    checkPortal({
      key: "rta_tars",
      label: "RTA TARS",
      baseUrlEnv: process.env.RTA_TARS_BASE_URL,
      tokenEnv: process.env.RTA_TARS_API_KEY,
      pathEnv: process.env.RTA_TARS_FINES_PATH,
      extraHeaders: rtaHeaders,
      lastSyncField: "lastRtaSyncAt",
    }),
    checkPortal({
      key: "salik",
      label: "Salik Fleet",
      baseUrlEnv: process.env.SALIK_API_BASE_URL,
      tokenEnv: process.env.SALIK_API_KEY || process.env.SALIK_ACCOUNT_TOKEN,
      lastSyncField: "lastSalikSyncAt",
    }),
    checkPortal({
      key: "darb",
      label: "Darb ITC",
      baseUrlEnv: process.env.DARB_API_BASE_URL,
      tokenEnv: process.env.DARB_API_KEY,
      lastSyncField: "lastDarbSyncAt",
    }),
    checkPortal({
      key: "dubai_police",
      label: "Dubai Police",
      baseUrlEnv: process.env.DUBAI_POLICE_API_BASE_URL,
      tokenEnv: process.env.DUBAI_POLICE_API_KEY,
      lastSyncField: "lastPoliceSyncAt",
    }),
  ]);

  let sampleGenerated = 0;
  if (mode === "demo_sample" && liveItems.length === 0) {
    const sampleContract = (await Contract.findOne({
      status: { $in: ["Active", "Completed"] },
      clientId: { $exists: true },
    })
      .sort({ updatedAt: -1 })
      .populate({ path: "unitId", select: "plate make model", strictPopulate: false })
      .lean()) as any;

    const fallbackUnit = sampleContract?.unitId || (await Unit.findOne({ plate: { $ne: "" } }).lean());
    const samplePlate = fallbackUnit?.plate || "X 51341";
    const baseTs = sampleContract?.startDate
      ? new Date(new Date(sampleContract.startDate).getTime() + 5 * 60 * 60 * 1000)
      : new Date();
    const stamp = Math.floor(Date.now() / 1000);

    liveItems.push(
      {
        authority: "Salik",
        category: "Toll",
        externalRef: `DEMO-SLK-${stamp}`,
        plateNumber: samplePlate,
        occurredAt: baseTs,
        locationOrGate: "Al Barsha Gate",
        offenceTitle: "Salik Gate Crossing (Sandbox Demo)",
        baseAmount: 4,
        knowledgeFee: 0,
      },
      {
        authority: "RTA",
        category: "Fine",
        externalRef: `DEMO-RTA-${stamp}`,
        plateNumber: samplePlate,
        occurredAt: new Date(baseTs.getTime() + 60 * 60 * 1000),
        locationOrGate: "Sheikh Zayed Road",
        offenceTitle: "Exceeding Speed Limit by <= 20 km/h (Sandbox Demo)",
        baseAmount: 300,
        knowledgeFee: 20,
      }
    );
    sampleGenerated = liveItems.length;
  }

  const ingestResult = await ingestTollAndFineRecords(liveItems);

  // Optional full autopilot: auto-create Post-Rental Tax Invoices + notify customers for matched records
  let autoInvoicedCount = 0;
  if (settings?.autoInvoiceOnSync && ingestResult.records.length > 0 && mode !== "demo_sample") {
    const matchedIds = ingestResult.records
      .filter((rec: any) => Boolean(rec.contractId || rec.clientId))
      .map((rec: any) => String(rec._id));

    if (matchedIds.length > 0) {
      const billRes = await billMatchedTollsAndFines({
        tollAndFineIds: matchedIds,
        sendNotification: true,
        authorName: triggeredBy,
      });
      autoInvoicedCount = billRes.count;
    }
  }

  if (Object.keys(syncedTimestamps).length > 0) {
    await FinanceSettings.findOneAndUpdate(
      { key: "default" },
      { $set: syncedTimestamps },
      { upsert: true }
    );
  }

  return {
    portalReports,
    integrationStatus,
    sampleGenerated,
    ingestResult,
    autoInvoicedCount,
  };
}
