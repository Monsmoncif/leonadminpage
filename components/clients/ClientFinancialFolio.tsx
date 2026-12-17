"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  CreditCard,
  Receipt,
  Wallet,
  ShieldAlert,
  Plus,
  Trash2,
  Printer,
  CheckCircle2,
} from "lucide-react";

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export default function ClientFinancialFolio({ clientId }: { clientId: string }) {
  const searchParams = useSearchParams();
  const [folio, setFolio] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"invoices" | "payments" | "tolls" | "cards">("invoices");

  // Add MIT Card Modal (Sandbox token or Stripe 3DS Checkout)
  const [showCardModal, setShowCardModal] = useState(false);
  const [cardForm, setCardForm] = useState({
    brand: "Visa",
    last4: "",
    expMonth: "12",
    expYear: String(new Date().getFullYear() + 3),
    authorizationSigned: true,
  });
  const [cardBusy, setCardBusy] = useState(false);

  const loadFolio = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/folio`, { cache: "no-store" });
      if (res.ok) setFolio(await res.json());
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    const setupSessionId = searchParams.get("setup_session_id");
    if (setupSessionId) {
      fetch(`/api/clients/${clientId}/payment-methods`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm_setup_session", sessionId: setupSessionId }),
      }).finally(() => {
        void loadFolio();
      });
    } else {
      void loadFolio();
    }
  }, [clientId, searchParams, loadFolio]);

  const handleStartStripe3DS = async () => {
    setCardBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/payment-methods`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_setup_session" }),
      });
      const json = await res.json().catch(() => ({}));
      if (json.checkoutUrl) {
        window.location.href = json.checkoutUrl;
        return;
      }
      alert("Stripe 3DS is in Ready mode (connect STRIPE_SECRET_KEY to redirect to live 3DS). You can save a card authorization token below for testing.");
    } finally {
      setCardBusy(false);
    }
  };

  const handleSaveTokenCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setCardBusy(true);
    try {
      const res = await fetch(`/api/clients/${clientId}/payment-methods`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brand: cardForm.brand,
          last4: cardForm.last4,
          expMonth: Number(cardForm.expMonth),
          expYear: Number(cardForm.expYear),
          authorizationSigned: cardForm.authorizationSigned,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to authorize card");
        return;
      }
      setShowCardModal(false);
      setCardForm({
        brand: "Visa",
        last4: "",
        expMonth: "12",
        expYear: String(new Date().getFullYear() + 3),
        authorizationSigned: true,
      });
      await loadFolio();
    } finally {
      setCardBusy(false);
    }
  };

  const handleRevokeCard = async (methodId: string) => {
    if (!confirm("Revoke saved MIT card authorization?")) return;
    await fetch(`/api/clients/${clientId}/payment-methods?methodId=${methodId}`, {
      method: "DELETE",
    });
    await loadFolio();
  };

  if (loading && !folio) {
    return (
      <div className="bg-card rounded-2xl border border-border p-6 text-xs text-text-muted">
        Loading customer financial folio...
      </div>
    );
  }

  if (!folio) return null;

  const ready = folio.readyToRent || { status: "Ready", blockers: [], warnings: [], docChecks: {} };

  return (
    <div className="space-y-6">
      {/* Ready to Rent Readiness Guard */}
      <div
        className={`rounded-2xl border p-5 shadow-sm space-y-3 ${
          ready.status === "Blocked"
            ? "bg-red-50 border-red-200"
            : ready.status === "Attention"
            ? "bg-blue-50/70 border-blue-200"
            : "bg-emerald-50/60 border-emerald-200"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {ready.status === "Blocked" ? (
              <XCircle className="w-5 h-5 text-red-600" />
            ) : ready.status === "Attention" ? (
              <AlertTriangle className="w-5 h-5 text-blue-600" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            )}
            <h3 className="text-sm font-bold text-zinc-900">
              Customer Rental Readiness: {ready.status}
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
            {Object.entries(ready.docChecks || {}).map(([docKey, st]: [string, any]) => (
              <span
                key={docKey}
                className={`px-2 py-0.5 rounded-full border ${
                  st === "expired"
                    ? "bg-red-100 text-red-800 border-red-300"
                    : st === "expiring_soon"
                    ? "bg-blue-100 text-blue-800 border-blue-300"
                    : st === "valid"
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                    : "bg-zinc-100 text-zinc-500 border-zinc-200"
                }`}
              >
                {docKey.replace("Status", "").toUpperCase()}: {String(st).replace("_", " ")}
              </span>
            ))}
          </div>
        </div>

        {(ready.blockers?.length > 0 || ready.warnings?.length > 0) && (
          <ul className="text-xs space-y-1 pl-1">
            {ready.blockers?.map((b: string, i: number) => (
              <li key={`b-${i}`} className="text-red-700 font-bold">
                • BLOCKER: {b}
              </li>
            ))}
            {ready.warnings?.map((w: string, i: number) => (
              <li key={`w-${i}`} className="text-blue-800">
                • Notice: {w}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Financial Folio Summary KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-[11px] font-semibold text-text-muted uppercase">Due Now</div>
          <div className={`text-xl font-bold mt-1 ${Number(folio.summary?.dueNow) > 0 ? "text-red-600" : "text-emerald-700"}`}>
            {fmtAed(folio.summary?.dueNow)}
          </div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-[11px] font-semibold text-text-muted uppercase">Total Paid</div>
          <div className="text-xl font-bold text-text-primary mt-1">{fmtAed(folio.summary?.paidTotal)}</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-[11px] font-semibold text-text-muted uppercase">Deposits Held</div>
          <div className="text-xl font-bold text-blue-700 mt-1">{fmtAed(folio.summary?.depositsHeld)}</div>
        </div>
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="text-[11px] font-semibold text-text-muted uppercase">Credit Wallet</div>
          <div className="text-xl font-bold text-purple-700 mt-1">{fmtAed(folio.summary?.creditBalance)}</div>
        </div>
      </div>

      {/* Financial Folio & MIT Card Vault Tabs */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
        <div className="p-4 border-b border-border bg-gray-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "invoices", label: `Invoices (${folio.invoices?.length || 0})`, icon: Receipt },
              { id: "payments", label: `Receipts & Deposits (${folio.payments?.length || 0})`, icon: Wallet },
              { id: "tolls", label: `Tolls & Fines (${folio.tollsAndFines?.length || 0})`, icon: ShieldAlert },
              { id: "cards", label: `Authorized Cards MIT (${folio.paymentMethods?.length || 0})`, icon: CreditCard },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    activeTab === t.id ? "bg-zinc-900 text-white" : "text-text-secondary hover:bg-gray-200/60"
                  }`}
                >
                  <Icon size={13} />
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowCardModal(true)}
            className="h-8 px-3 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus size={13} /> Authorize Card (MIT)
          </button>
        </div>

        <div className="p-0 overflow-x-auto">
          {activeTab === "invoices" && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-zinc-50 border-b border-border text-zinc-500 uppercase">
                  <th className="py-2.5 px-4">Invoice</th>
                  <th className="py-2.5 px-4">Type & Vehicle</th>
                  <th className="py-2.5 px-4 text-right">Total (Incl. VAT)</th>
                  <th className="py-2.5 px-4 text-right">Due</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {(folio.invoices || []).map((inv: any) => (
                  <tr key={inv._id} className="hover:bg-zinc-50/50">
                    <td className="py-2.5 px-4 font-bold">
                      <Link href={`/finance/invoices/${inv._id}`} className="text-red-600 hover:underline">
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td className="py-2.5 px-4">
                      <div>{inv.invoiceType}</div>
                      <div className="text-[11px] text-zinc-400">{inv.vehicleLabel}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold">{fmtAed(inv.totalAmount)}</td>
                    <td className="py-2.5 px-4 text-right font-bold text-red-600">{fmtAed(inv.remainingAmount)}</td>
                    <td className="py-2.5 px-4 font-semibold">{inv.status}</td>
                    <td className="py-2.5 px-4 text-right">
                      <Link href={`/finance/invoices/${inv._id}/print`} target="_blank" className="text-zinc-600 hover:text-zinc-900">
                        <Printer size={14} className="inline" />
                      </Link>
                    </td>
                  </tr>
                ))}
                {(!folio.invoices || folio.invoices.length === 0) && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-zinc-400">No invoices on file for this customer.</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {activeTab === "payments" && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-zinc-50 border-b border-border text-zinc-500 uppercase">
                  <th className="py-2.5 px-4">Receipt #</th>
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Category & Method</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {(folio.payments || []).map((p: any) => (
                  <tr key={p._id} className="hover:bg-zinc-50/50">
                    <td className="py-2.5 px-4 font-mono font-bold">{p.receiptNumber}</td>
                    <td className="py-2.5 px-4">{new Date(p.paidAt).toLocaleDateString("en-GB")}</td>
                    <td className="py-2.5 px-4">{p.category} ({p.method})</td>
                    <td className={`py-2.5 px-4 text-right font-bold ${p.direction === "refund" ? "text-red-600" : "text-emerald-700"}`}>
                      {p.direction === "refund" ? "-" : "+"} {fmtAed(p.amount)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <Link href={`/finance/receipts/${p._id}/print`} target="_blank" className="text-zinc-600 hover:text-zinc-900">
                        <Printer size={14} className="inline" />
                      </Link>
                    </td>
                  </tr>
                ))}
                {(!folio.payments || folio.payments.length === 0) && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-zinc-400">No payment or deposit receipts yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {activeTab === "tolls" && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-zinc-50 border-b border-border text-zinc-500 uppercase">
                  <th className="py-2.5 px-4">Authority</th>
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Details</th>
                  <th className="py-2.5 px-4 text-right">Amount</th>
                  <th className="py-2.5 px-4">Billing Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {(folio.tollsAndFines || []).map((t: any) => (
                  <tr key={t._id} className="hover:bg-zinc-50/50">
                    <td className="py-2.5 px-4 font-bold">{t.authority}</td>
                    <td className="py-2.5 px-4">{new Date(t.occurredAt).toLocaleString("en-GB")}</td>
                    <td className="py-2.5 px-4">{t.offenceTitle || t.category} {t.locationOrGate ? `• ${t.locationOrGate}` : ""}</td>
                    <td className="py-2.5 px-4 text-right font-bold">{fmtAed(t.totalBilledAmount)}</td>
                    <td className="py-2.5 px-4 font-semibold">{t.customerBillingStatus}</td>
                  </tr>
                ))}
                {(!folio.tollsAndFines || folio.tollsAndFines.length === 0) && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-zinc-400">No tolls or traffic fines linked to this customer.</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          {activeTab === "cards" && (
            <div className="p-4 space-y-3">
              {(folio.paymentMethods || []).map((m: any) => (
                <div key={m._id} className="border border-border rounded-xl p-3.5 flex items-center justify-between bg-zinc-50/50">
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                    <div>
                      <div className="text-xs font-bold text-zinc-900">
                        {m.brand} •••• {m.last4} <span className="text-zinc-400 font-normal">(Exp {m.expMonth}/{m.expYear})</span>
                      </div>
                      <div className="text-[11px] text-emerald-700">
                        {m.authorizationSigned ? "Signed Post-Rental MIT Mandate" : "Unsigned"} • Gateway: {m.gateway}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => handleRevokeCard(m._id)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                    title="Revoke card"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {(!folio.paymentMethods || folio.paymentMethods.length === 0) && (
                <div className="py-6 text-center text-xs text-zinc-400">
                  No authorized MIT card tokens on file. Click "Authorize Card (MIT)" to enroll via Stripe 3DS or record a terminal mandate token.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Authorize Card Modal */}
      {showCardModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-red-600" />
              Authorize Card Token (Post-Rental MIT)
            </h3>
            <p className="text-xs text-zinc-500">
              For security, full card numbers are never stored in Leon ERP. Use Stripe 3DS Checkout when keys are connected, or record the tokenized card last-4 & signed mandate below.
            </p>

            <button
              type="button"
              onClick={handleStartStripe3DS}
              disabled={cardBusy}
              className="w-full h-10 rounded-xl bg-zinc-900 text-white text-xs font-bold hover:bg-zinc-800"
            >
              Launch Stripe 3DS Card Setup Session
            </button>

            <div className="border-t border-zinc-200 pt-4">
              <form onSubmit={handleSaveTokenCard} className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 mb-1">Brand</label>
                    <select
                      value={cardForm.brand}
                      onChange={(e) => setCardForm({ ...cardForm, brand: e.target.value })}
                      className="w-full h-9 px-2 text-xs border border-zinc-200 rounded-lg"
                    >
                      <option value="Visa">Visa</option>
                      <option value="Mastercard">Mastercard</option>
                      <option value="Amex">Amex</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 mb-1">Last 4 Digits</label>
                    <input
                      required
                      maxLength={4}
                      minLength={4}
                      pattern="\d{4}"
                      value={cardForm.last4}
                      onChange={(e) => setCardForm({ ...cardForm, last4: e.target.value })}
                      placeholder="4242"
                      className="w-full h-9 px-3 text-sm font-mono border border-zinc-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-600 mb-1">Exp MM/YY</label>
                    <div className="flex gap-1">
                      <input
                        value={cardForm.expMonth}
                        onChange={(e) => setCardForm({ ...cardForm, expMonth: e.target.value })}
                        className="w-1/2 h-9 px-1.5 text-xs text-center border border-zinc-200 rounded-lg"
                      />
                      <input
                        value={cardForm.expYear}
                        onChange={(e) => setCardForm({ ...cardForm, expYear: e.target.value })}
                        className="w-1/2 h-9 px-1.5 text-xs text-center border border-zinc-200 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cardForm.authorizationSigned}
                    onChange={(e) => setCardForm({ ...cardForm, authorizationSigned: e.target.checked })}
                  />
                  Customer signed Post-Rental Card Authorization Mandate
                </label>

                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowCardModal(false)} className="h-9 px-4 text-xs font-semibold text-zinc-600">
                    Cancel
                  </button>
                  <button type="submit" disabled={cardBusy} className="h-9 px-4 text-xs font-bold bg-red-600 text-white rounded-lg hover:bg-red-700">
                    Save Token Authorization
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
