export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { parseTollsAndFinesCsv } from "@/lib/toll-fine-matcher";
import { ingestTollAndFineRecords, IncomingTollFineInput } from "@/lib/toll-fine-ingest";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();

    let rows: IncomingTollFineInput[] = [];
    if (typeof body.csvText === "string" && body.csvText.trim()) {
      rows = parseTollsAndFinesCsv(body.csvText);
    } else if (Array.isArray(body.records)) {
      rows = body.records.map((r: any) => ({
        authority: r.authority || "RTA",
        category: r.category || "Fine",
        externalRef: r.externalRef,
        plateNumber: r.plateNumber,
        occurredAt: r.occurredAt || new Date(),
        locationOrGate: r.locationOrGate || "",
        offenceTitle: r.offenceTitle || "",
        baseAmount: Number(r.baseAmount || 0),
        knowledgeFee: Number(r.knowledgeFee || 0),
        authorityStatus: r.authorityStatus || "Unpaid",
        rawPayload: r,
      }));
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No valid rows found. Provide CSV with Plate, Date/Time, Authority, Amount columns." },
        { status: 400 }
      );
    }

    const result = await ingestTollAndFineRecords(rows);
    return NextResponse.json({
      success: true,
      parsedCount: rows.length,
      inserted: result.inserted,
      skippedDuplicates: result.skippedDuplicates,
      matchedCount: result.matchedCount,
      postReturnNewCount: result.postReturnNewCount,
    });
  } catch (err: any) {
    console.error("POST /api/tolls-fines/import error:", err);
    return NextResponse.json({ error: err?.message || "Failed to import tolls/fines" }, { status: 500 });
  }
}
