export const dynamic = "force-dynamic";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { requireAdminSession } from "@/lib/admin-auth";
import { billMatchedTollsAndFines } from "@/lib/toll-fine-billing";

/**
 * Bundles matched PendingReview tolls/fines into PostRental Tax Invoice(s),
 * links source records -> "Invoiced", generates Payment Link, and notifies customer.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdminSession();
    if (!auth.ok) return auth.response;

    await connectDB();
    const body = await req.json();
    const ids: string[] = Array.isArray(body.tollAndFineIds) ? body.tollAndFineIds : [];

    const result = await billMatchedTollsAndFines({
      tollAndFineIds: ids,
      sendNotification: body.sendNotification !== false,
      sendEmail: body.sendEmail !== false,
      sendWhatsApp: body.sendWhatsApp !== false,
      authorName: auth.user.name || "Admin",
    });

    if (result.error || result.count === 0) {
      return NextResponse.json(
        { error: result.error || "No billable records found." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { createdInvoices: result.createdInvoices, count: result.count },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("POST /api/tolls-fines/bill error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to generate toll/fine invoices" },
      { status: 500 }
    );
  }
}
