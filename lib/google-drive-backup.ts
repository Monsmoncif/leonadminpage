import crypto from "crypto";
import * as XLSX from "xlsx";
import PDFDocument from "pdfkit";
import { Contract } from "@/models/Contract";
import { Invoice } from "@/models/Invoice";
import { Payment } from "@/models/Payment";
import { TollAndFineTransaction } from "@/models/TollAndFineTransaction";
import { Client } from "@/models/Client";
import { Unit } from "@/models/Unit";
import { Transaction } from "@/models/Transaction";
import { Supplier } from "@/models/Supplier";
import { BlacklistEntry } from "@/models/BlacklistEntry";
import { FinanceSettings, getOrCreateFinanceSettings } from "@/models/FinanceSettings";

export function isGoogleDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_EMAIL?.trim() &&
      process.env.GOOGLE_DRIVE_PRIVATE_KEY?.trim()
  );
}

/**
 * Builds a complete multi-sheet Excel (.xlsx) backup covering all business tables.
 * Intentionally excludes passwords, portal credentials, and private bank credentials.
 */
export async function buildFullBackupWorkbook(): Promise<{
  buffer: Buffer;
  counts: Record<string, number>;
}> {
  const [contracts, invoices, payments, tolls, clients, units, expenses, suppliers, blacklist] =
    await Promise.all([
      Contract.find({})
        .populate({ path: "clientId", select: "name phone", strictPopulate: false })
        .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
        .sort({ createdAt: -1 })
        .lean(),
      Invoice.find({}).sort({ issuedAt: -1 }).lean(),
      Payment.find({}).sort({ paidAt: -1 }).lean(),
      TollAndFineTransaction.find({}).sort({ occurredAt: -1 }).lean(),
      Client.find({}).sort({ createdAt: -1 }).lean(),
      Unit.find({}).sort({ make: 1, model: 1 }).lean(),
      Transaction.find({ type: "expense", status: { $ne: "voided" } }).sort({ date: -1 }).lean(),
      Supplier.find({}).sort({ name: 1 }).lean(),
      BlacklistEntry.find({}).sort({ createdAt: -1 }).lean(),
    ]);

  const wb = XLSX.utils.book_new();

  const appendSheet = (name: string, rows: Record<string, any>[]) => {
    const safeRows = rows.length > 0 ? rows : [{ Info: `No ${name.toLowerCase()} records yet` }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  };

  appendSheet(
    "Contracts",
    (contracts as any[]).map((c) => ({
      "Contract #": c.contractNumber || String(c._id).slice(-6),
      Type: c.contractType,
      Status: c.status,
      Delivery: c.deliveryStatus,
      Customer: c.clientId?.name || c.personalizedPersonName || "",
      Vehicle: c.unitId ? `${c.unitId.make} ${c.unitId.model}` : "",
      Plate: c.unitId?.plate || "",
      "Start Date": c.startDate ? new Date(c.startDate).toISOString().slice(0, 10) : "",
      "End Date": c.endDate ? new Date(c.endDate).toISOString().slice(0, 10) : "",
      Days: c.totalDays || 1,
      "Total (AED)": Number(c.totalAmount || 0),
      "Deposit (AED)": Number(c.depositAmount || 0),
      "Advance (AED)": Number(c.advancePayment || 0),
      "Signed Remotely": c.remoteSignedAt ? "Yes" : "No",
    }))
  );

  appendSheet(
    "Tax Invoices",
    (invoices as any[]).map((i) => ({
      "Invoice #": i.invoiceNumber,
      Type: i.invoiceType,
      Date: i.issuedAt ? new Date(i.issuedAt).toISOString().slice(0, 10) : "",
      Customer: i.customerName,
      Vehicle: i.vehicleLabel || "",
      "Excl VAT (AED)": Number(i.subtotalExclVat || 0),
      "VAT 5% (AED)": Number(i.vatTotal || 0),
      "Total (AED)": Number(i.totalAmount || 0),
      "Paid (AED)": Number(i.paidAmount || 0),
      "Remaining (AED)": Number(i.remainingAmount || 0),
      Status: i.status,
    }))
  );

  appendSheet(
    "Payments",
    (payments as any[]).map((p) => ({
      "Receipt #": p.receiptNumber,
      Date: p.paidAt ? new Date(p.paidAt).toISOString().slice(0, 10) : "",
      Direction: p.direction,
      Category: p.category,
      Method: p.method,
      Account: p.account,
      "Amount (AED)": Number(p.amount || 0),
      Status: p.status,
      Reference: p.reference || "",
    }))
  );

  appendSheet(
    "Tolls & Fines",
    (tolls as any[]).map((t) => ({
      Authority: t.authority,
      Category: t.category,
      Ref: t.externalRef,
      Plate: t.plateNumber,
      Occurred: t.occurredAt ? new Date(t.occurredAt).toISOString() : "",
      Location: t.locationOrGate || "",
      Offence: t.offenceTitle || "",
      "Base (AED)": Number(t.baseAmount || 0),
      "Knowledge Fee": Number(t.knowledgeFee || 0),
      "Admin Fee": Number(t.adminFee || 0),
      "Total Billed": Number(t.totalBilledAmount || 0),
      Status: t.customerBillingStatus,
    }))
  );

  appendSheet(
    "Vehicles",
    (units as any[]).map((u) => ({
      Make: u.make,
      Model: u.model,
      Year: u.year,
      Plate: u.plate,
      Color: u.color || "",
      Status: u.status,
      "Daily Rate (AED)": Number(u.dailyRate || 0),
      "Reg Expiry": u.registrationExpiry ? new Date(u.registrationExpiry).toISOString().slice(0, 10) : "",
      "Insurance Expiry": u.insuranceExpiry ? new Date(u.insuranceExpiry).toISOString().slice(0, 10) : "",
    }))
  );

  appendSheet(
    "Clients",
    (clients as any[]).map((cl) => ({
      Name: cl.name,
      Company: cl.companyName || "",
      Type: cl.clientType || cl.customerType || "",
      Phone: cl.phone || "",
      Email: cl.email || "",
      Nationality: cl.nationality || "",
      Status: cl.status,
      "ID / Passport": cl.passportNumber || cl.idNumber || "",
      "License #": cl.licenseNumber || "",
    }))
  );

  appendSheet(
    "Expenses",
    (expenses as any[]).map((ex) => ({
      "Txn ID": ex.transactionId,
      Date: ex.date ? new Date(ex.date).toISOString().slice(0, 10) : "",
      Title: ex.title,
      Category: ex.category,
      Vehicle: ex.carModel || "",
      Supplier: ex.supplierName || "",
      Account: ex.account || "Cashbox",
      "Input VAT (AED)": Number(ex.vatAmount || 0),
      "Amount (AED)": Number(ex.amount || 0),
    }))
  );

  appendSheet(
    "Suppliers & Blacklist",
    [
      ...(suppliers as any[]).map((s) => ({
        RecordType: "Supplier",
        Name: s.name,
        CategoryOrReason: s.category,
        TRNOrID: s.trn || "",
        Phone: s.phone || "",
        Status: s.isActive ? "Active" : "Inactive",
      })),
      ...(blacklist as any[]).map((b) => ({
        RecordType: "Blacklist",
        Name: b.fullName,
        CategoryOrReason: b.reason,
        TRNOrID: b.idNumber || b.passportNumber || "",
        Phone: b.phone || "",
        Status: `${b.status} (${b.severity})`,
      })),
    ]
  );

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return {
    buffer,
    counts: {
      contracts: contracts.length,
      invoices: invoices.length,
      payments: payments.length,
      tolls: tolls.length,
      clients: clients.length,
      units: units.length,
      expenses: expenses.length,
      suppliers: suppliers.length,
      blacklist: blacklist.length,
    },
  };
}

function renderPdfBuffer(title: string, subtitle: string, rows: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 42, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(17).fillColor("#111827").text(title);
    doc.fontSize(9.5).fillColor("#6B7280").text(subtitle);
    doc.moveDown(0.8);
    doc.moveTo(42, doc.y).lineTo(553, doc.y).strokeColor("#E5E7EB").stroke();
    doc.moveDown(0.8);

    if (rows.length === 0) {
      doc.fontSize(10).fillColor("#6B7280").text("No records available for this backup period.");
    } else {
      for (const line of rows) {
        if (doc.y > 760) doc.addPage();
        doc.fontSize(9).fillColor("#1F2937").text(line, { lineGap: 3 });
      }
    }
    doc.end();
  });
}

export async function buildSignedContractsPdf(): Promise<Buffer> {
  const [settings, contracts] = await Promise.all([
    getOrCreateFinanceSettings(),
    Contract.find({
      $or: [
        { customerSignature: { $exists: true, $ne: "" } },
        { status: { $in: ["Active", "Completed"] } },
      ],
    })
      .populate({ path: "clientId", select: "name", strictPopulate: false })
      .populate({ path: "unitId", select: "make model plate", strictPopulate: false })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
  ]);

  const lines = (contracts as any[]).map((c) => {
    const car = c.unitId ? `${c.unitId.make} ${c.unitId.model} (${c.unitId.plate})` : "Vehicle";
    const client = c.clientId?.name || c.personalizedPersonName || "Customer";
    const s = c.startDate ? new Date(c.startDate).toISOString().slice(0, 10) : "";
    const e = c.endDate ? new Date(c.endDate).toISOString().slice(0, 10) : "";
    return `#${c.contractNumber || String(c._id).slice(-6)} | ${c.status} | ${client} | ${car} | ${s} -> ${e} | AED ${Number(c.totalAmount || 0).toLocaleString()} (Dep: ${Number(c.depositAmount || 0)})`;
  });

  return renderPdfBuffer(
    `${settings.companyName || "Leon Car Rental L.L.C."} — Signed Contracts Archive`,
    `Generated ${new Date().toISOString().slice(0, 10)} • ${lines.length} contract(s)`,
    lines
  );
}

export async function buildTaxInvoicesPdf(): Promise<Buffer> {
  const [settings, invoices] = await Promise.all([
    getOrCreateFinanceSettings(),
    Invoice.find({}).sort({ issuedAt: -1 }).limit(300).lean(),
  ]);

  const lines = (invoices as any[]).map((inv) => {
    const dt = inv.issuedAt ? new Date(inv.issuedAt).toISOString().slice(0, 10) : "";
    return `${inv.invoiceNumber} | ${dt} | ${inv.customerName} | ${inv.vehicleLabel || "-"} | Excl VAT: ${Number(inv.subtotalExclVat || 0).toFixed(2)} | VAT 5%: ${Number(inv.vatTotal || 0).toFixed(2)} | Total: AED ${Number(inv.totalAmount || 0).toFixed(2)} | Paid: ${Number(inv.paidAmount || 0).toFixed(2)} | ${inv.status}`;
  });

  return renderPdfBuffer(
    `${settings.companyName || "Leon Car Rental L.L.C."} — UAE Tax Invoices Archive`,
    `TRN: ${settings.companyTrn || "Not set"} • Generated ${new Date().toISOString().slice(0, 10)} • ${lines.length} invoice(s)`,
    lines
  );
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getGoogleDriveAccessToken(): Promise<string> {
  const clientEmail = process.env.GOOGLE_DRIVE_CLIENT_EMAIL?.trim();
  const privateKeyRaw = process.env.GOOGLE_DRIVE_PRIVATE_KEY?.trim();
  if (!clientEmail || !privateKeyRaw) {
    throw new Error("Google Drive credentials missing (GOOGLE_DRIVE_CLIENT_EMAIL & GOOGLE_DRIVE_PRIVATE_KEY).");
  }
  const privateKey = privateKeyRaw.replace(/\\n/g, "\n");
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/drive.file",
      aud: "https://oauth2.googleapis.com/token",
      exp: nowSec + 3600,
      iat: nowSec,
    })
  );
  const sign = crypto.createSign("RSA-SHA256");
  sign.update(`${header}.${payload}`);
  sign.end();
  const signature = base64UrlEncode(sign.sign(privateKey));
  const assertion = `${header}.${payload}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }).toString(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || `Google OAuth failed (${res.status})`);
  }
  return data.access_token;
}

async function createDriveFolder(accessToken: string, name: string, parentFolderId?: string): Promise<string> {
  const metadata: any = {
    name,
    mimeType: "application/vnd.google-apps.folder",
  };
  if (parentFolderId) metadata.parents = [parentFolderId];

  const res = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(metadata),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) {
    throw new Error(data.error?.message || `Failed to create Drive folder (${res.status})`);
  }
  return data.id;
}

async function uploadFileToDrive(params: {
  accessToken: string;
  folderId: string;
  fileName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ id: string; name: string }> {
  const boundary = `leon_backup_${crypto.randomBytes(8).toString("hex")}`;
  const metadata = JSON.stringify({
    name: params.fileName,
    parents: [params.folderId],
  });

  const prefix = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
    "utf8"
  );
  const suffix = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const body = Buffer.concat([prefix, params.buffer, suffix]);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) {
    throw new Error(data.error?.message || `Failed to upload ${params.fileName} (${res.status})`);
  }
  return { id: data.id, name: params.fileName };
}

export async function runGoogleDriveBackup(overrideFolderId?: string) {
  const settings = await getOrCreateFinanceSettings();
  const cfg = settings.googleDriveBackup || {
    enabled: true,
    folderId: "",
    includeContracts: true,
    includeInvoices: true,
    includeSpreadsheets: true,
  };

  const parentFolderId = (overrideFolderId || cfg.folderId || process.env.GOOGLE_DRIVE_FOLDER_ID || "").trim();
  const dateTag = new Date().toISOString().slice(0, 10);

  const accessToken = await getGoogleDriveAccessToken();
  const backupFolderId = await createDriveFolder(
    accessToken,
    `Leon_Backup_${dateTag}`,
    parentFolderId || undefined
  );

  const uploadedFiles: Array<{ id: string; name: string }> = [];

  if (cfg.includeSpreadsheets !== false) {
    const { buffer } = await buildFullBackupWorkbook();
    uploadedFiles.push(
      await uploadFileToDrive({
        accessToken,
        folderId: backupFolderId,
        fileName: `Leon_Full_Data_${dateTag}.xlsx`,
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        buffer,
      })
    );
  }

  if (cfg.includeContracts !== false) {
    const pdfBuf = await buildSignedContractsPdf();
    uploadedFiles.push(
      await uploadFileToDrive({
        accessToken,
        folderId: backupFolderId,
        fileName: `Leon_Signed_Contracts_${dateTag}.pdf`,
        mimeType: "application/pdf",
        buffer: pdfBuf,
      })
    );
  }

  if (cfg.includeInvoices !== false) {
    const invPdf = await buildTaxInvoicesPdf();
    uploadedFiles.push(
      await uploadFileToDrive({
        accessToken,
        folderId: backupFolderId,
        fileName: `Leon_Tax_Invoices_${dateTag}.pdf`,
        mimeType: "application/pdf",
        buffer: invPdf,
      })
    );
  }

  const folderUrl = `https://drive.google.com/drive/folders/${backupFolderId}`;
  const summaryText = `Uploaded ${uploadedFiles.length} file(s): ${uploadedFiles.map((f) => f.name).join(", ")}`;

  await FinanceSettings.findOneAndUpdate(
    { key: "default" },
    {
      $set: {
        "googleDriveBackup.lastBackupAt": new Date(),
        "googleDriveBackup.lastBackupStatus": "Success",
        "googleDriveBackup.lastBackupSummary": summaryText,
        "googleDriveBackup.lastBackupFolderUrl": folderUrl,
      },
    },
    { upsert: true }
  );

  return {
    success: true,
    folderId: backupFolderId,
    folderUrl,
    uploadedFiles,
    summaryText,
  };
}
