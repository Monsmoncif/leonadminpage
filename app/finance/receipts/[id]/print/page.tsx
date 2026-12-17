"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function ReceiptPrintPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch(`/api/finance/payments/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setData(d));
  }, [id]);

  if (!data?.payment) {
    return <div className="p-10 text-sm text-zinc-500">Loading printable receipt...</div>;
  }

  const p = data.payment;
  const s = data.settings || {};
  const isRefund = p.direction === "refund";

  return (
    <div className="min-h-screen bg-zinc-100 py-8 px-4 print:bg-white print:p-0">
      <div className="max-w-2xl mx-auto mb-4 flex justify-end print:hidden">
        <button
          onClick={() => window.print()}
          className="h-9 px-4 inline-flex items-center gap-2 text-xs font-bold bg-zinc-900 text-white rounded-lg hover:bg-zinc-800"
        >
          <Printer className="w-4 h-4" />
          Print Receipt PDF
        </button>
      </div>

      <div className="max-w-2xl mx-auto bg-white border border-zinc-200 rounded-xl p-8 print:border-0 shadow-sm space-y-6">
        <div className="flex justify-between items-start border-b border-zinc-200 pb-5">
          <div>
            <h1 className="text-xl font-extrabold text-zinc-900">
              {isRefund ? "REFUND VOUCHER" : "PAYMENT RECEIPT"}
            </h1>
            <p className="text-xs text-zinc-500">{isRefund ? "سند صرف / إرجاع تأمين" : "سند قبض رسمي"}</p>
            <div className="mt-3 text-xs text-zinc-600">
              <div className="font-bold text-zinc-900">{s.companyName || "Leon Car Rental L.L.C."}</div>
              <div>{s.companyAddress || "19D Street - Al Quoz Industrial Area 3 - Dubai, UAE"}</div>
              {s.companyTrn && <div>TRN: {s.companyTrn}</div>}
            </div>
          </div>
          <div className="text-right text-xs space-y-1">
            <div className="text-lg font-bold font-mono text-red-600">{p.receiptNumber}</div>
            <div>Date: <strong>{new Date(p.paidAt || p.createdAt).toLocaleString("en-GB")}</strong></div>
            <div>Status: <strong>{p.status}</strong></div>
          </div>
        </div>

        <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-4 grid grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-zinc-500 uppercase font-bold">Customer</div>
            <div className="text-sm font-bold text-zinc-900 mt-0.5">{p.clientId?.name || "Customer"}</div>
          </div>
          <div>
            <div className="text-zinc-500 uppercase font-bold">Allocation</div>
            <div className="font-semibold text-zinc-900 mt-0.5">
              {p.invoiceId?.invoiceNumber ? `Invoice ${p.invoiceId.invoiceNumber}` : p.category}
            </div>
            {p.unitId && (
              <div className="text-zinc-500">{p.unitId.make} {p.unitId.model} ({p.unitId.plate})</div>
            )}
          </div>
        </div>

        <div className="border border-zinc-200 rounded-lg overflow-hidden text-xs">
          <div className="flex justify-between px-4 py-3 border-b border-zinc-100">
            <span className="text-zinc-500">Transaction Category</span>
            <span className="font-bold text-zinc-900">{p.category}</span>
          </div>
          <div className="flex justify-between px-4 py-3 border-b border-zinc-100">
            <span className="text-zinc-500">Payment Method</span>
            <span className="font-bold text-zinc-900">{p.method} {p.cardLast4 ? `(${p.cardBrand || "Card"} •••• ${p.cardLast4})` : ""}</span>
          </div>
          <div className="flex justify-between px-4 py-3 border-b border-zinc-100">
            <span className="text-zinc-500">Treasury Account</span>
            <span className="font-bold text-zinc-900">{p.depositTo}</span>
          </div>
          {p.reference && (
            <div className="flex justify-between px-4 py-3 border-b border-zinc-100">
              <span className="text-zinc-500">Reference</span>
              <span className="font-mono text-zinc-900">{p.reference}</span>
            </div>
          )}
          <div className="flex justify-between px-4 py-4 bg-zinc-50">
            <span className="font-bold text-sm text-zinc-900">{isRefund ? "Total Refunded" : "Total Received"}</span>
            <span className={`font-extrabold text-base ${isRefund ? "text-red-600" : "text-emerald-700"}`}>
              {fmtAed(p.amount)}
            </span>
          </div>
        </div>

        {p.notes && (
          <p className="text-xs text-zinc-500 italic">Notes: {p.notes}</p>
        )}

        <div className="pt-4 border-t border-zinc-200 flex justify-between text-[11px] text-zinc-400">
          <span>Recorded by: {p.authorName || "System"}</span>
          <span>Generated by Leon Rent Car ERP</span>
        </div>
      </div>
    </div>
  );
}
