"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function TaxInvoicePrintPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/finance/invoices/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setData(d));
  }, [id]);

  if (!data?.invoice) {
    return <div className="p-10 text-sm text-zinc-500">Loading printable Tax Invoice...</div>;
  }

  const inv = data.invoice;
  const settings = data.settings || {};

  return (
    <div className="min-h-screen bg-zinc-100 py-8 px-4 print:bg-white print:p-0">
      <div className="max-w-3xl mx-auto mb-4 flex justify-end print:hidden">
        <button
          onClick={() => window.print()}
          className="h-9 px-4 inline-flex items-center gap-2 text-xs font-bold bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
        >
          <Printer className="w-4 h-4" />
          Print / Save PDF
        </button>
      </div>

      <div className="max-w-3xl mx-auto bg-white border border-zinc-200 rounded-xl p-8 print:border-0 print:rounded-none shadow-sm space-y-6">
        <div className="flex justify-between items-start border-b border-zinc-200 pb-6">
          <div>
            <h1 className="text-2xl font-extrabold text-zinc-900 tracking-tight">TAX INVOICE</h1>
            <p className="text-xs font-semibold text-zinc-500 mt-0.5">فاتورة ضريبية معتمدة (الإمارات)</p>
            <div className="mt-3 text-xs text-zinc-600 space-y-0.5">
              <div className="font-bold text-zinc-900 text-sm">{inv.companyName || settings.companyName || "Leon Car Rental L.L.C."}</div>
              <div>{settings.companyAddress || "19D Street - Al Quoz Industrial Area 3 - Dubai, UAE"}</div>
              <div>TRN: <span className="font-mono font-bold text-zinc-900">{inv.companyTrn || settings.companyTrn || "TRN Pending Setup"}</span></div>
            </div>
          </div>

          <div className="text-right text-xs space-y-1">
            <div className="text-base font-bold font-mono text-red-600">{inv.invoiceNumber}</div>
            <div>Issued: <strong>{new Date(inv.issuedAt).toLocaleDateString("en-GB")}</strong></div>
            <div>Due Date: <strong>{new Date(inv.dueDate || inv.issuedAt).toLocaleDateString("en-GB")}</strong></div>
            <div>Status: <strong>{inv.status}</strong></div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 text-xs bg-zinc-50 p-4 rounded-lg border border-zinc-200">
          <div className="space-y-1">
            <div className="font-bold uppercase text-zinc-500">Bill To</div>
            <div className="font-bold text-sm text-zinc-900">{inv.customerName}</div>
            {inv.customerTrn && <div>Customer TRN: {inv.customerTrn}</div>}
          </div>
          <div className="space-y-1">
            <div className="font-bold uppercase text-zinc-500">Rental Details</div>
            <div className="font-semibold text-zinc-900">{inv.vehicleLabel || "—"}</div>
            {inv.contractId?.contractNumber && <div>Contract #: {inv.contractId.contractNumber}</div>}
          </div>
        </div>

        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-y border-zinc-300 bg-zinc-100/70 font-bold text-zinc-700 uppercase">
              <th className="py-2.5 px-3">Description</th>
              <th className="py-2.5 px-3 text-center">Qty</th>
              <th className="py-2.5 px-3 text-right">Taxable</th>
              <th className="py-2.5 px-3 text-right">VAT %</th>
              <th className="py-2.5 px-3 text-right">VAT AED</th>
              <th className="py-2.5 px-3 text-right">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {(inv.lineItems || []).map((l: any, idx: number) => (
              <tr key={idx}>
                <td className="py-2.5 px-3 font-medium text-zinc-900">{l.description}</td>
                <td className="py-2.5 px-3 text-center">{l.quantity}</td>
                <td className="py-2.5 px-3 text-right">{fmtAed(l.taxableAmount)}</td>
                <td className="py-2.5 px-3 text-right">{l.vatRate}%</td>
                <td className="py-2.5 px-3 text-right">{fmtAed(l.vatAmount)}</td>
                <td className="py-2.5 px-3 text-right font-bold">{fmtAed(l.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex flex-col sm:flex-row justify-between gap-6 pt-4 border-t border-zinc-200">
          <div className="text-xs text-zinc-500 max-w-sm space-y-1">
            <p className="font-bold text-zinc-700">UAE VAT & Authority Note:</p>
            <p>
              Standard UAE 5% VAT applies to vehicle rental and company service fees. Official government traffic fines,
              Salik tolls, Darb tolls, and refundable security deposits are outside standard taxable VAT (0%).
            </p>
            {inv.paymentLinkUrl && Number(inv.remainingAmount) > 0 && (
              <p className="pt-2 text-zinc-700">
                Pay online: <span className="font-mono break-all text-red-600">{inv.paymentLinkUrl}</span>
              </p>
            )}
          </div>

          <div className="w-64 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-500">Taxable Subtotal (5%)</span>
              <span className="font-semibold">{fmtAed(inv.taxableSubtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Exempt Govt / Tolls (0%)</span>
              <span className="font-semibold">{fmtAed(inv.exemptSubtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">UAE VAT (5%)</span>
              <span className="font-semibold">{fmtAed(inv.vatTotal)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-zinc-900 border-t border-zinc-200 pt-1.5">
              <span>Invoice Total</span>
              <span>{fmtAed(inv.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Paid</span>
              <span>{fmtAed(inv.paidAmount)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-red-600 border-t border-zinc-200 pt-1.5">
              <span>Balance Due</span>
              <span>{fmtAed(inv.remainingAmount)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
