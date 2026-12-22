export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import {
  buildFullBackupWorkbook,
  buildSignedContractsPdf,
  buildTaxInvoicesPdf,
} from "@/lib/google-drive-backup";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const type = req.nextUrl.searchParams.get("type")?.trim() || "xlsx";
    const dateTag = new Date().toISOString().slice(0, 10);

    if (type === "contracts_pdf") {
      const pdf = await buildSignedContractsPdf();
      return new NextResponse(new Uint8Array(pdf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Leon_Signed_Contracts_${dateTag}.pdf"`,
        },
      });
    }

    if (type === "invoices_pdf") {
      const pdf = await buildTaxInvoicesPdf();
      return new NextResponse(new Uint8Array(pdf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="Leon_Tax_Invoices_${dateTag}.pdf"`,
        },
      });
    }

    const { buffer } = await buildFullBackupWorkbook();
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Leon_Full_Backup_${dateTag}.xlsx"`,
      },
    });
  } catch (err: any) {
    console.error("GET /api/backup/export error:", err);
    return NextResponse.json({ error: err?.message || "Failed to generate backup" }, { status: 500 });
  }
}
