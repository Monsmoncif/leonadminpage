"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Printer,
  Send,
  Zap,
  Copy,
  Check,
  CreditCard,
  AlertTriangle,
  Plus,
  ShieldCheck,
  ExternalLink,
} from "lucide-react";

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  // Payment Modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Cash");
  const [payCategory, setPayCategory] = useState("Rental");
  const [payRef, setPayRef] = useState("");
  const [submittingPay, setSubmittingPay] = useState(false);

  // Auto-charge controls
  const [notifyFirst, setNotifyFirst] = useState(true);
  const [disputeReasonInput, setDisputeReasonInput] = useState("");
  const [autoChargeBusy, setAutoChargeBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/invoices/${id}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setPayAmount(String(json.invoice?.remainingAmount || 0));
        setDisputeReasonInput(json.invoice?.disputedReason || "");
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAutoCharge = async (simulateOutcome?: "approved" | "declined") => {
    setAutoChargeBusy(true);
    try {
      const res = await fetch(`/api/finance/invoices/${id}/auto-charge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notifyCustomerFirst: notifyFirst,
          simulateOutcome,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.outcome === "Approved") {
        alert("Card Approved! Payment receipt recorded & sent to customer.");
      } else if (json.outcome === "Declined") {
        alert(`Bank Declined: ${json.reason}. Payment Link generated & sent to customer.`);
      } else {
        alert(`${json.outcome || "Notice"}: ${json.reason || json.error || "Check status."}`);
      }
      await load();
    } finally {
      setAutoChargeBusy(false);
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingPay(true);
    try {
      const res = await fetch("/api/finance/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: id,
          amount: Number(payAmount),
          method: payMethod,
          category: payCategory,
          reference: payRef,
          sendReceipt: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to record payment");
        return;
      }
      setShowPayModal(false);
      await load();
    } finally {
      setSubmittingPay(false);
    }
  };

  const handlePatch = async (payload: Record<string, any>) => {
    const res = await fetch(`/api/finance/invoices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      await load();
    }
  };

  if (loading) return <div className="p-8 text-sm text-zinc-500">Loading tax invoice...</div>;
  if (!data?.invoice) return <div className="p-8 text-sm text-red-600">Invoice not found.</div>;

  const inv = data.invoice;
  const savedCards = data.savedCards || [];
  const payments = data.payments || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link href="/finance/invoices" className="p-2 rounded-lg border border-zinc-200 hover:bg-zinc-50">
            <ArrowLeft className="w-4 h-4 text-zinc-700" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-zinc-900">{inv.invoiceNumber}</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-zinc-900 text-white">{inv.status}</span>
            </div>
            <p className="text-sm text-zinc-500">
              {inv.customerName} • {inv.vehicleLabel || "Rental Service"} • {inv.invoiceType}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/finance/invoices/${id}/print`}
            target="_blank"
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold bg-white border border-zinc-200 text-zinc-800 rounded-lg hover:bg-zinc-50"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </Link>
          <button
            onClick={() => handlePatch({ action: "send_notification" })}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold bg-white border border-zinc-200 text-blue-700 rounded-lg hover:bg-blue-50"
          >
            <Send className="w-3.5 h-3.5" />
            Send WhatsApp & Gmail
          </button>
          {Number(inv.remainingAmount) > 0 && (
            <button
              onClick={() => setShowPayModal(true)}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Payment
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Line Items & Payment History */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between bg-zinc-50/70">
              <h2 className="text-sm font-bold text-zinc-900">Tax Invoice Breakdown</h2>
              <span className="text-xs text-zinc-500">
                TRN: {inv.companyTrn || "Not set in Finance Settings"}
              </span>
            </div>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-[11px] font-bold text-zinc-500 uppercase">
                  <th className="py-2.5 px-4">Item</th>
                  <th className="py-2.5 px-4 text-center">Qty</th>
                  <th className="py-2.5 px-4 text-right">Taxable</th>
                  <th className="py-2.5 px-4 text-right">VAT</th>
                  <th className="py-2.5 px-4 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {(inv.lineItems || []).map((l: any, idx: number) => (
                  <tr key={idx}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-zinc-900">{l.description}</div>
                      <div className="text-[11px] text-zinc-400">{l.category}</div>
                    </td>
                    <td className="py-3 px-4 text-center text-zinc-600">{l.quantity}</td>
                    <td className="py-3 px-4 text-right text-zinc-700">{fmtAed(l.taxableAmount)}</td>
                    <td className="py-3 px-4 text-right text-xs text-zinc-500">
                      {l.vatRate}% ({fmtAed(l.vatAmount)})
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-zinc-900">{fmtAed(l.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="p-5 border-t border-zinc-200 bg-zinc-50/50 space-y-1.5 text-sm max-w-xs ml-auto">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal (Excl. VAT)</span>
                <span>{fmtAed(inv.subtotalExclVat)}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>UAE VAT (5%)</span>
                <span>{fmtAed(inv.vatTotal)}</span>
              </div>
              <div className="flex justify-between font-bold text-zinc-900 pt-1.5 border-t border-zinc-200">
                <span>Total Invoice</span>
                <span>{fmtAed(inv.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>Paid to Date</span>
                <span>{fmtAed(inv.paidAmount)}</span>
              </div>
              <div className="flex justify-between font-bold text-red-600 text-base pt-1">
                <span>Balance Due</span>
                <span>{fmtAed(inv.remainingAmount)}</span>
              </div>
            </div>
          </div>

          {/* Payment Receipts History */}
          <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-200">
              <h2 className="text-sm font-bold text-zinc-900">Linked Receipts & Deposit Entries ({payments.length})</h2>
            </div>
            <div className="divide-y divide-zinc-100">
              {payments.map((p: any) => (
                <div key={p._id} className="px-5 py-3 flex items-center justify-between text-sm">
                  <div>
                    <div className="font-bold text-zinc-900">
                      {p.receiptNumber} • {p.category} ({p.method})
                    </div>
                    <div className="text-xs text-zinc-500">
                      {new Date(p.paidAt).toLocaleString("en-GB")} • {p.depositTo} {p.cardLast4 ? `• •••• ${p.cardLast4}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`font-bold ${p.status === "Voided" ? "line-through text-zinc-400" : "text-emerald-700"}`}>
                      {fmtAed(p.amount)}
                    </span>
                    <Link
                      href={`/finance/receipts/${p._id}/print`}
                      target="_blank"
                      className="text-xs font-semibold text-zinc-600 hover:text-zinc-900 border border-zinc-200 px-2 py-1 rounded"
                    >
                      Receipt PDF
                    </Link>
                  </div>
                </div>
              ))}
              {payments.length === 0 && (
                <div className="p-6 text-center text-xs text-zinc-400">No payments linked to this invoice yet.</div>
              )}
            </div>
          </div>
        </div>

        {/* Flowchart 1: Saved Card Auto-Charge & Payment Link Control */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-zinc-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-zinc-900 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-red-600" />
                MIT Saved Card Auto-Charge
              </h2>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-zinc-100 text-zinc-700">
                {inv.autoChargeStatus || "None"}
              </span>
            </div>

            {savedCards.length > 0 ? (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Authorized Token On File
                </div>
                <div className="text-emerald-800">
                  {savedCards[0].brand} •••• {savedCards[0].last4} (Exp {savedCards[0].expMonth}/{savedCards[0].expYear})
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
                <div>
                  No signed MIT card token saved for this customer. Add card token on{" "}
                  {inv.clientId?._id ? (
                    <Link href={`/clients/${inv.clientId._id}`} className="underline font-bold">
                      Client Profile
                    </Link>
                  ) : (
                    "Client Profile"
                  )}{" "}
                  or share Payment Link below.
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyFirst}
                onChange={(e) => setNotifyFirst(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Notify customer before auto-charge (Flowchart step)
            </label>

            {inv.autoChargeError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {inv.autoChargeError}
              </div>
            )}

            <div className="space-y-2">
              <button
                disabled={autoChargeBusy || Number(inv.remainingAmount) <= 0}
                onClick={() => handleAutoCharge()}
                className="w-full h-9 text-xs font-bold bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5 text-blue-400" />
                Execute Auto-Charge ({fmtAed(inv.remainingAmount)})
              </button>

              {Number(inv.remainingAmount) > 0 && savedCards.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    disabled={autoChargeBusy}
                    onClick={() => handleAutoCharge("approved")}
                    className="h-8 text-[11px] font-semibold border border-emerald-200 text-emerald-700 bg-emerald-50 rounded-lg hover:bg-emerald-100"
                  >
                    Sandbox: Approve
                  </button>
                  <button
                    disabled={autoChargeBusy}
                    onClick={() => handleAutoCharge("declined")}
                    className="h-8 text-[11px] font-semibold border border-red-200 text-red-700 bg-red-50 rounded-lg hover:bg-red-100"
                  >
                    Sandbox: Bank Decline
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Hosted Payment Link */}
          <div className="bg-white rounded-xl border border-zinc-200 p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-zinc-900">Hosted Payment Link</h3>
            {inv.paymentLinkUrl ? (
              <div className="space-y-2">
                <div className="p-2.5 bg-zinc-50 border border-zinc-200 rounded-lg text-xs font-mono break-all text-zinc-600">
                  {inv.paymentLinkUrl}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(inv.paymentLinkUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1800);
                    }}
                    className="flex-1 h-8 text-xs font-semibold border border-zinc-200 rounded-lg hover:bg-zinc-50 inline-flex items-center justify-center gap-1"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy Link"}
                  </button>
                  <a
                    href={inv.paymentLinkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex-1 h-8 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 inline-flex items-center justify-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open Page
                  </a>
                </div>
              </div>
            ) : (
              <button
                onClick={() => handlePatch({ action: "generate_payment_link" })}
                className="w-full h-9 text-xs font-semibold border border-zinc-200 rounded-lg hover:bg-zinc-50"
              >
                Generate Payment Link
              </button>
            )}
          </div>

          {/* Dispute / Hold Controls */}
          <div className="bg-white rounded-xl border border-zinc-200 p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-zinc-900">Status, Hold & Dispute Guard</h3>
            <input
              value={disputeReasonInput}
              onChange={(e) => setDisputeReasonInput(e.target.value)}
              placeholder="Dispute reason (blocks auto-charge)..."
              className="w-full h-9 px-3 text-xs border border-zinc-200 rounded-lg"
            />
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => handlePatch({ disputedReason: disputeReasonInput, status: disputeReasonInput ? "OnHold" : undefined })}
                className="h-8 px-3 text-xs font-semibold bg-blue-100 text-blue-800 rounded-lg hover:bg-blue-200"
              >
                Save Dispute / Hold
              </button>
              <button
                onClick={() => handlePatch({ status: "WrittenOff" })}
                className="h-8 px-3 text-xs font-semibold bg-zinc-100 text-zinc-700 rounded-lg hover:bg-zinc-200"
              >
                Write Off
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Add Payment Modal */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSavePayment} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-zinc-900">Record Payment Against {inv.invoiceNumber}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Amount (AED)</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-zinc-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm border border-zinc-200 rounded-lg"
                >
                  <option value="Cash">Cash (Cashbox)</option>
                  <option value="Card">Card POS (Bank)</option>
                  <option value="BankTransfer">Bank Transfer</option>
                  <option value="FromDeposit">Deduct from Deposit</option>
                  <option value="FromCredit">Apply Customer Credit</option>
                  <option value="Crypto">Crypto / USDT</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">Category</label>
              <select
                value={payCategory}
                onChange={(e) => setPayCategory(e.target.value)}
                className="w-full h-9 px-2.5 text-sm border border-zinc-200 rounded-lg"
              >
                <option value="Rental">Rental Settlement</option>
                <option value="TollsAndFines">Tolls & Fines Recovery</option>
                <option value="Damage">Damage Settlement</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">Reference / Auth Code</label>
              <input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="POS Ref / Bank Ref"
                className="w-full h-9 px-3 text-sm border border-zinc-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="h-9 px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingPay}
                className="h-9 px-4 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700"
              >
                {submittingPay ? "Saving..." : "Confirm Payment & Receipt"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
