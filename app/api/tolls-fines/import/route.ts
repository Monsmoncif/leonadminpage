export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import {
  parseTollsAndFinesCsvWithMeta,
  parseTollsAndFinesTable,
} from "@/lib/toll-fine-matcher";
import { ingestTollAndFineRecords, IncomingTollFineInput } from "@/lib/toll-fine-ingest";
import type { TrafficAuthority } from "@/models/TollAndFineTransaction";

const ALLOWED_HINTS = new Set<string>([
  "auto",
  "RTA",
  "Dubai Police",
  "Abu Dhabi Police",
  "Sharjah Police",
  "Ajman Police",
  "Salik",
  "Darb",
  "Parkin",
  "Mawaqif",
]);

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

function sanitizeHint(raw: unknown): TrafficAuthority | "auto" {
  const s = String(raw || "auto").trim();
  return ALLOWED_HINTS.has(s) ? (s as TrafficAuthority | "auto") : "auto";
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();

    const contentType = req.headers.get("content-type") || "";
    let rows: IncomingTollFineInput[] = [];
    let detectedPortal: TrafficAuthority | "Mixed" = "RTA";
    let fileName = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const authorityHint = sanitizeHint(formData.get("authorityHint"));
      const csvFallback = formData.get("csvText");

      if (file && typeof file !== "string") {
        fileName = file.name || "upload";
        if (file.size > MAX_UPLOAD_BYTES) {
          return NextResponse.json(
            { error: "File is too large. Maximum supported size is 15 MB." },
            { status: 400 }
          );
        }

        if (/\.xlsx?$/i.test(fileName)) {
          const buffer = Buffer.from(await file.arrayBuffer());
          const workbook = XLSX.read(buffer, { type: "buffer", raw: true });
          const portalSet = new Set<TrafficAuthority>();

          for (const sheetName of workbook.SheetNames) {
            const sheet = workbook.Sheets[sheetName];
            if (!sheet) continue;
            const tableRows = XLSX.utils.sheet_to_json(sheet, {
              header: 1,
              raw: true,
              defval: "",
            }) as unknown[][];
            if (tableRows.length < 2) continue;

            const parsed = parseTollsAndFinesTable(tableRows, {
              authorityHint,
              fileName,
            });
            if (parsed.rows.length > 0) {
              rows.push(...parsed.rows);
              for (const r of parsed.rows) portalSet.add(r.authority);
            }
          }

          if (portalSet.size === 1) {
            detectedPortal = Array.from(portalSet)[0];
          } else if (portalSet.size > 1) {
            detectedPortal = "Mixed";
          } else if (authorityHint !== "auto") {
            detectedPortal = authorityHint;
          }
        } else if (/\.(csv|txt)$/i.test(fileName)) {
          const text = await file.text();
          const parsed = parseTollsAndFinesCsvWithMeta(text, {
            authorityHint,
            fileName,
          });
          rows = parsed.rows;
          detectedPortal = parsed.detectedPortal;
        } else {
          return NextResponse.json(
            {
              error:
                "Unsupported file format. Please upload an Excel (.xlsx, .xls) or CSV (.csv) export from Salik, Darb, RTA, or Dubai Police.",
            },
            { status: 400 }
          );
        }
      } else if (typeof csvFallback === "string" && csvFallback.trim()) {
        const parsed = parseTollsAndFinesCsvWithMeta(csvFallback, { authorityHint });
        rows = parsed.rows;
        detectedPortal = parsed.detectedPortal;
      }
    } else {
      const body = await req.json();
      const authorityHint = sanitizeHint(body.authorityHint);
      fileName = typeof body.fileName === "string" ? body.fileName : "";

      if (typeof body.csvText === "string" && body.csvText.trim()) {
        const parsed = parseTollsAndFinesCsvWithMeta(body.csvText, {
          authorityHint,
          fileName,
        });
        rows = parsed.rows;
        detectedPortal = parsed.detectedPortal;
      } else if (Array.isArray(body.records)) {
        rows = body.records.map((r: any) => ({
          authority: r.authority || (authorityHint !== "auto" ? authorityHint : "RTA"),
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
        const uniqueAuth = new Set(rows.map((r) => r.authority));
        detectedPortal = uniqueAuth.size === 1 ? Array.from(uniqueAuth)[0] : "Mixed";
      }
    }

    if (rows.length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid toll or fine rows found. Make sure the Excel/CSV file includes Plate Number and Date/Amount columns.",
        },
        { status: 400 }
      );
    }

    const result = await ingestTollAndFineRecords(rows);
    return NextResponse.json({
      success: true,
      detectedPortal,
      fileName: fileName || undefined,
      parsedCount: rows.length,
      inserted: result.inserted,
      skippedDuplicates: result.skippedDuplicates,
      matchedCount: result.matchedCount,
      postReturnNewCount: result.postReturnNewCount,
    });
  } catch (err: any) {
    console.error("POST /api/tolls-fines/import error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to import tolls/fines" },
      { status: 500 }
    );
  }
}
