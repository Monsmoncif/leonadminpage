export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { Contract } from "@/models/Contract";
import { Unit } from "@/models/Unit";
import { FinanceSettings } from "@/models/FinanceSettings";
import { ingestTollAndFineRecords, IncomingTollFineInput } from "@/lib/toll-fine-ingest";
import { getIntegrationStatusSummary } from "@/lib/payment-gateway";

/**
 * Automated UAE Government Authority Sync Endpoint.
 * - Uses official RTA / Salik / Darb / Dubai Police API keys when present in environment variables.
 * - Supports explicit `mode: "demo_sample"` only when testing sandbox pipeline against existing fleet plates without live API keys.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json().catch(() => ({}));
    const provider = String(body.provider || "all");
    const integrationStatus = getIntegrationStatusSummary();

    const liveItems: IncomingTollFineInput[] = [];
    const portalReports: Array<{ portal: string; status: string; fetched: number }> = [];

    const checkPortal = async (
      key: "rta_tars" | "salik" | "darb" | "dubai_police",
      label: string,
      baseUrlEnv: string | undefined,
      tokenEnv: string | undefined
    ) => {
      if (provider !== "all" && provider !== key) return;
      if (!baseUrlEnv?.trim() || !tokenEnv?.trim()) {
        portalReports.push({ portal: label, status: "ready_for_keys (use CSV import or connect API key)", fetched: 0 });
        return;
      }
      try {
        const res = await fetch(`${baseUrlEnv.replace(/\/+$/, "")}/transactions`, {
          headers: { Authorization: `Bearer ${tokenEnv.trim()}`, Accept: "application/json" },
        });
        if (!res.ok) {
          portalReports.push({ portal: label, status: `HTTP ${res.status}`, fetched: 0 });
          return;
        }
        const payload = await res.json().catch(() => ({}));
        const rows = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
        for (const r of rows) {
          if (!r.plateNumber && !r.plate) continue;
          liveItems.push({
            authority: label.includes("Salik")
              ? "Salik"
              : label.includes("Darb")
              ? "Darb"
              : label.includes("Police")
              ? "Dubai Police"
              : "RTA",
            category: label.includes("Salik") || label.includes("Darb") ? "Toll" : "Fine",
            externalRef: String(r.reference || r.ticketNumber || r.tripId || `${key}-${Date.now()}-${Math.random()}`),
            plateNumber: String(r.plateNumber || r.plate),
            occurredAt: r.occurredAt || r.date || new Date(),
            locationOrGate: String(r.location || r.gateName || ""),
            offenceTitle: String(r.description || r.violationName || `${label} Charge`),
            baseAmount: Number(r.amount || 0),
            knowledgeFee: Number(r.knowledgeFee || 0),
            rawPayload: r,
          });
        }
        portalReports.push({ portal: label, status: "synced", fetched: rows.length });
      } catch (err: any) {
        portalReports.push({ portal: label, status: `error: ${err?.message || "request failed"}`, fetched: 0 });
      }
    };

    await Promise.all([
      checkPortal("rta_tars", "RTA TARS", process.env.RTA_TARS_BASE_URL, process.env.RTA_TARS_API_KEY),
      checkPortal("salik", "Salik Fleet", process.env.SALIK_API_BASE_URL, process.env.SALIK_API_KEY || process.env.SALIK_ACCOUNT_TOKEN),
      checkPortal("darb", "Darb ITC", process.env.DARB_API_BASE_URL, process.env.DARB_API_KEY),
      checkPortal("dubai_police", "Dubai Police", process.env.DUBAI_POLICE_API_BASE_URL, process.env.DUBAI_POLICE_API_KEY),
    ]);

    let sampleGenerated = 0;
    if (body.mode === "demo_sample" && liveItems.length === 0) {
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

    await FinanceSettings.findOneAndUpdate(
      { key: "default" },
      {
        $set: {
          lastSalikSyncAt: new Date(),
          lastDarbSyncAt: new Date(),
          lastRtaSyncAt: new Date(),
          lastPoliceSyncAt: new Date(),
        },
      },
      { upsert: true }
    );

    return NextResponse.json({
      portalReports,
      integrationStatus,
      sampleGenerated,
      ingestResult,
    });
  } catch (err: any) {
    console.error("POST /api/tolls-fines/sync error:", err);
    return NextResponse.json({ error: err?.message || "Failed to sync tolls and fines" }, { status: 500 });
  }
}
