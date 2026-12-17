import nodemailer from "nodemailer";
import connectDB from "@/lib/db";
import { Invoice } from "@/models/Invoice";
import { Client } from "@/models/Client";
import { getOrCreateFinanceSettings } from "@/models/FinanceSettings";
import { buildBaseEmailLayout, buildDetailRow, getEmailLogoAttachment } from "@/lib/email-templates";
import { sendWhatsApp, formatPhoneNumberForWhatsApp } from "@/lib/whatsapp";

function getTransporter() {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.gmail.com",
    port: parseInt(process.env.SMTP_PORT || "587"),
    secure: process.env.SMTP_SECURE === "true",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function escapeHtml(text?: string): string {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendFinanceNotice(params: {
  invoiceId: string;
  kind: "invoice" | "receipt" | "payment_link" | "toll_notice" | "pre_charge";
  sendEmail?: boolean;
  sendWhatsApp?: boolean;
  receiptNumber?: string;
  amountPaid?: number;
  declineReason?: string;
}) {
  const results: { email: boolean; whatsapp: boolean; error?: string } = {
    email: false,
    whatsapp: false,
  };

  try {
    await connectDB();
    const [invoice, settings] = await Promise.all([
      Invoice.findById(params.invoiceId).lean() as Promise<any>,
      getOrCreateFinanceSettings(),
    ]);
    if (!invoice) {
      return { ...results, error: "Invoice not found" };
    }

    const client = invoice.clientId
      ? ((await Client.findById(invoice.clientId).select("name email phone trn").lean()) as any)
      : null;
    const customerName = client?.name || invoice.customerName || "Valued Customer";
    const customerEmail = client?.email ? String(client.email).trim() : "";
    const customerPhone = client?.phone ? String(client.phone).trim() : "";

    const baseUrl = (process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
    const paymentLink = invoice.paymentLinkToken ? `${baseUrl}/pay/${invoice.paymentLinkToken}` : "";

    let title = `Tax Invoice ${invoice.invoiceNumber}`;
    let subtitle = `${settings.companyName}${settings.companyTrn ? ` • TRN ${settings.companyTrn}` : ""}`;
    let intro = `Please find the details of your Tax Invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong> below.`;

    if (params.kind === "receipt") {
      title = `Payment Receipt ${params.receiptNumber || invoice.invoiceNumber}`;
      subtitle = "Official Payment Confirmation";
      intro = `Thank you. We received a payment of <strong>AED ${(params.amountPaid ?? invoice.paidAmount ?? 0).toLocaleString()}</strong> against invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong>.`;
    } else if (params.kind === "payment_link") {
      title = `Payment Required: ${invoice.invoiceNumber}`;
      subtitle = "Secure Online Payment Link";
      intro = params.declineReason
        ? `An automatic card charge attempt for <strong>${escapeHtml(invoice.invoiceNumber)}</strong> was declined by your bank (${escapeHtml(params.declineReason)}). Please complete payment securely using the payment link below.`
        : `Please complete the remaining balance of <strong>AED ${Number(invoice.remainingAmount || 0).toLocaleString()}</strong> for <strong>${escapeHtml(invoice.invoiceNumber)}</strong> using the link below.`;
    } else if (params.kind === "toll_notice") {
      title = `Post-Rental Tolls & Traffic Fines Notice (${invoice.invoiceNumber})`;
      subtitle = "Salik / Darb / RTA / Police Recovery Statement";
      intro = `New toll crossings or traffic fines matched to your rental (${escapeHtml(invoice.vehicleLabel || "Vehicle")}) have been billed on invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong>.`;
    } else if (params.kind === "pre_charge") {
      title = `Upcoming Authorized Card Charge (${invoice.invoiceNumber})`;
      subtitle = "Post-Rental Charge Notification";
      intro = `As authorized under your signed rental agreement, invoice <strong>${escapeHtml(invoice.invoiceNumber)}</strong> (<strong>AED ${Number(invoice.remainingAmount || 0).toLocaleString()}</strong>) has been verified for automatic settlement.`;
    }

    const linesHtml = (invoice.lineItems || [])
      .map(
        (line: any) => `
          <tr>
            <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:12px;color:#0f172a;">${escapeHtml(line.description)}</td>
            <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:12px;color:#475569;text-align:right;">${line.vatRate}%</td>
            <td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-size:12px;font-weight:600;color:#0f172a;text-align:right;">AED ${Number(line.lineTotal || 0).toLocaleString()}</td>
          </tr>
        `
      )
      .join("");

    const summaryRows = [
      buildDetailRow("Invoice Number", escapeHtml(invoice.invoiceNumber)),
      buildDetailRow("Vehicle", escapeHtml(invoice.vehicleLabel || "N/A")),
      buildDetailRow("Subtotal (Excl. VAT)", `AED ${Number(invoice.subtotalExclVat || 0).toLocaleString()}`),
      buildDetailRow("UAE VAT (5%)", `AED ${Number(invoice.vatTotal || 0).toLocaleString()}`),
      buildDetailRow("Total Amount", `AED ${Number(invoice.totalAmount || 0).toLocaleString()}`),
      buildDetailRow("Paid Amount", `AED ${Number(invoice.paidAmount || 0).toLocaleString()}`),
      buildDetailRow("Balance Due", `AED ${Number(invoice.remainingAmount || 0).toLocaleString()}`, true),
    ].join("");

    const ctaHtml = paymentLink && Number(invoice.remainingAmount || 0) > 0
      ? `<div style="margin:24px 0;text-align:center;">
           <a href="${paymentLink}" style="display:inline-block;background-color:#dc2626;color:#ffffff;font-weight:700;font-size:14px;padding:12px 28px;border-radius:8px;text-decoration:none;">
             Pay Online Now (AED ${Number(invoice.remainingAmount || 0).toLocaleString()})
           </a>
         </div>`
      : "";

    const contentHtml = `
      <p style="margin:0 0 14px;font-size:14px;color:#334155;">Dear <strong>${escapeHtml(customerName)}</strong>,</p>
      <p style="margin:0 0 18px;font-size:13px;color:#475569;line-height:1.6;">${intro}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;background:#fafafa;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;">
        ${summaryRows}
      </table>
      ${
        linesHtml
          ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;">
               <tr style="background:#f8fafc;">
                 <th style="padding:8px 12px;text-align:left;font-size:11px;color:#64748b;text-transform:uppercase;">Description</th>
                 <th style="padding:8px 12px;text-align:right;font-size:11px;color:#64748b;text-transform:uppercase;">VAT</th>
                 <th style="padding:8px 12px;text-align:right;font-size:11px;color:#64748b;text-transform:uppercase;">Total</th>
               </tr>
               ${linesHtml}
             </table>`
          : ""
      }
      ${ctaHtml}
    `;

    const html = buildBaseEmailLayout({
      title,
      subtitle,
      referenceBadge: invoice.invoiceNumber,
      contentHtml,
    });

    if (params.sendEmail !== false && customerEmail.includes("@")) {
      const transporter = getTransporter();
      if (transporter && process.env.SMTP_USER) {
        try {
          const logoAtt = getEmailLogoAttachment();
          await transporter.sendMail({
            from: `"${settings.companyName || "Leon Rent Car"}" <${process.env.SMTP_USER}>`,
            to: customerEmail,
            subject: `${title} | ${settings.companyName || "Leon Rent Car"}`,
            html,
            attachments: logoAtt ? [logoAtt] : [],
          });
          results.email = true;
          await Invoice.findByIdAndUpdate(invoice._id, { $set: { emailSentAt: new Date() } });
        } catch (mailErr) {
          console.error("[FinanceNotice] Email send error:", mailErr);
        }
      }
    }

    if (params.sendWhatsApp !== false && customerPhone) {
      const waTarget = formatPhoneNumberForWhatsApp(customerPhone);
      if (waTarget) {
        const waHeader =
          params.kind === "receipt"
            ? `✅ *إيصال دفع / Payment Receipt (${params.receiptNumber || invoice.invoiceNumber})*`
            : params.kind === "toll_notice"
            ? `🚨 *إشعار سالك ومخالفات / Tolls & Fines Notice (${invoice.invoiceNumber})*`
            : params.kind === "payment_link"
            ? `💳 *رابط دفع مستحق / Payment Link (${invoice.invoiceNumber})*`
            : `🧾 *فاتورة ضريبية / Tax Invoice (${invoice.invoiceNumber})*`;

        const waMsg =
          `${waHeader}\n\n` +
          `👤 *العميل / Client:* ${customerName}\n` +
          (invoice.vehicleLabel ? `🚙 *السيارة / Vehicle:* ${invoice.vehicleLabel}\n` : "") +
          `💰 *الإجمالي / Total:* AED ${Number(invoice.totalAmount || 0).toLocaleString()}\n` +
          (params.kind === "receipt"
            ? `💵 *المبلغ المدفوع / Paid:* AED ${Number(params.amountPaid ?? invoice.paidAmount ?? 0).toLocaleString()}\n`
            : `📌 *المتبقي / Balance Due:* AED ${Number(invoice.remainingAmount || 0).toLocaleString()}\n`) +
          (paymentLink && Number(invoice.remainingAmount || 0) > 0
            ? `\n🔗 *الدفع الإلكتروني السريع / Pay Online:*\n${paymentLink}\n`
            : "") +
          `\n— *${settings.companyName || "Leon Rent Car"}*`;

        const waRes = await sendWhatsApp({ to: waTarget, message: waMsg });
        if (waRes.success) {
          results.whatsapp = true;
          await Invoice.findByIdAndUpdate(invoice._id, { $set: { whatsappSentAt: new Date() } });
        }
      }
    }
  } catch (err: any) {
    console.error("[FinanceNotice] Unexpected error:", err);
    results.error = err?.message || "Failed to dispatch finance notification";
  }

  return results;
}
