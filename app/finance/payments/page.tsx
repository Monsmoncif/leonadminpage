"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  Printer,
  Ban,
  CreditCard,
  ShieldCheck,
  Coins,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";

const TABS = [
  { id: "all", label: "All Entries" },
  { id: "received", label: "Payments Received" },
  { id: "deposits", label: "Deposits Ledger" },
  { id: "from_deposit", label: "From Deposit" },
  { id: "from_credit", label: "From Credit" },
  { id: "refunded", label: "Refunded" },
  { id: "voided", label: "Voided" },
];

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export default function PaymentsPage() {
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [payments, setPayments] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [clients, setClients] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [form, setForm] = useState({
    clientId: "",
    invoiceId: "",
    category: "Rental",
    direction: "inflow",
    method: "Cash",
    amount: "",
    reference: "",
    notes: "",
    sendReceipt: true,
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tab });
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/finance/payments?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPayments(data.payments || []);
        setSummary(data.summary || null);
      }
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const openModal = async () => {
    setShowAdd(true);
    if (clients.length === 0) {
      const [cRes, iRes] = await Promise.all([
        fetch("/api/clients?slim=true&skipStats=true"),
        fetch("/api/finance/invoices?openOnly=true"),
      ]);
      if (cRes.ok) {
        const cd = await cRes.json();
        setClients(cd.clients || []);
      }
      if (iRes.ok) {
        const id = await iRes.json();
        setInvoices(id.invoices || []);
      }
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/finance/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount || 0),
          clientId: form.clientId || undefined,
          invoiceId: form.invoiceId || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to save payment");
        return;
      }
      setShowAdd(false);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (id: string, receiptNumber: string) => {
    const reason = prompt(`Void receipt ${receiptNumber}? Enter reason:`, "Entered by mistake");
    if (!reason) return;
    const res = await fetch(`/api/finance/payments/${id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    if (res.ok) await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Payments, Receipts & Security Deposits</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Track official payment receipts (R-#), security deposit holdings & refunds (RF-#), and customer credit applications.
          </p>
        </div>
        <button
          onClick={openModal}
          className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Record Receipt / Deposit Refund
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase flex items-center justify-between">
            Operating Receipts <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-lg font-bold text-emerald-700 mt-1">{fmtAed(summary?.totalInflows)}</div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase flex items-center justify-between">
            Deposits Taken <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
          </div>
          <div className="text-lg font-bold text-blue-800 mt-1">{fmtAed(summary?.depositsCollected)}</div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase flex items-center justify-between">
            Deposits Refunded <ArrowUpRight className="w-3.5 h-3.5 text-blue-600" />
          </div>
          <div className="text-lg font-bold text-blue-700 mt-1">{fmtAed(summary?.depositsRefunded)}</div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase flex items-center justify-between">
            Total Refunds Out <Coins className="w-3.5 h-3.5 text-red-600" />
          </div>
          <div className="text-lg font-bold text-red-600 mt-1">{fmtAed(summary?.totalRefunds)}</div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="bg-white rounded-xl border border-zinc-200 p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors ${
                tab === t.id ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Receipt R-#, ref, author..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold text-zinc-500 uppercase">
                <th className="py-3 px-4">Receipt #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Customer & Contract</th>
                <th className="py-3 px-4">Category & Method</th>
                <th className="py-3 px-4">Account</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {payments.map((p: any) => (
                <tr key={p._id} className={`hover:bg-zinc-50/70 ${p.status === "Voided" ? "opacity-55" : ""}`}>
                  <td className="py-3 px-4 font-mono font-bold text-zinc-900 text-xs">
                    {p.receiptNumber}
                    {p.status === "Voided" && <span className="ml-1.5 text-[10px] text-red-600 font-sans">(VOID)</span>}
                  </td>
                  <td className="py-3 px-4 text-xs text-zinc-500">
                    {new Date(p.paidAt || p.createdAt).toLocaleDateString("en-GB")}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-zinc-900 text-xs">{p.clientId?.name || "Walk-in / Client"}</div>
                    <div className="text-[11px] text-zinc-500">
                      {p.invoiceId?.invoiceNumber ? (
                        <Link href={`/finance/invoices/${p.invoiceId._id}`} className="text-red-600 hover:underline">
                          {p.invoiceId.invoiceNumber}
                        </Link>
                      ) : (
                        "—"
                      )}
                      {p.unitId ? ` • ${p.unitId.make} ${p.unitId.model} (${p.unitId.plate})` : ""}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <span className="px-2 py-0.5 rounded bg-zinc-100 font-semibold text-zinc-700 mr-1.5">{p.category}</span>
                    <span className="text-zinc-500">{p.method}{p.cardLast4 ? ` •••• ${p.cardLast4}` : ""}</span>
                  </td>
                  <td className="py-3 px-4 text-xs text-zinc-600">{p.depositTo}</td>
                  <td
                    className={`py-3 px-4 text-right font-bold text-xs ${
                      p.direction === "refund" ? "text-red-600" : "text-emerald-700"
                    }`}
                  >
                    {p.direction === "refund" ? "-" : "+"} {fmtAed(p.amount)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        href={`/finance/receipts/${p._id}/print`}
                        target="_blank"
                        title="Print Receipt PDF"
                        className="p-1.5 rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </Link>
                      {p.status !== "Voided" && (
                        <button
                          onClick={() => handleVoid(p._id, p.receiptNumber)}
                          title="Void Receipt"
                          className="p-1.5 rounded-lg border border-zinc-200 text-red-600 hover:bg-red-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && payments.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-zinc-400">
                    No receipts found in this view.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-zinc-900 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-red-600" />
              Record Receipt / Deposit Transaction
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => {
                    const cat = e.target.value;
                    setForm({
                      ...form,
                      category: cat,
                      direction: cat === "DepositRefund" ? "refund" : "inflow",
                    });
                  }}
                  className="w-full h-9 px-2 text-xs border border-zinc-200 rounded-lg"
                >
                  <option value="Rental">Rental Payment</option>
                  <option value="TollsAndFines">Tolls & Fines Payment</option>
                  <option value="DepositTaken">Take Security Deposit</option>
                  <option value="DepositRefund">Refund Security Deposit</option>
                  <option value="CustomerCredit">Add Customer Credit</option>
                  <option value="Damage">Damage Payment</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Method</label>
                <select
                  value={form.method}
                  onChange={(e) => setForm({ ...form, method: e.target.value })}
                  className="w-full h-9 px-2 text-xs border border-zinc-200 rounded-lg"
                >
                  <option value="Cash">Cash (Cashbox)</option>
                  <option value="Card">Card POS (Bank)</option>
                  <option value="BankTransfer">Bank Transfer</option>
                  <option value="FromDeposit">Deduct From Deposit</option>
                  <option value="FromCredit">Deduct From Credit</option>
                  <option value="Crypto">Crypto</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">Customer</label>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className="w-full h-9 px-2.5 text-sm border border-zinc-200 rounded-lg"
              >
                <option value="">Select client...</option>
                {clients.map((c: any) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">Allocate to Open Invoice (Optional)</label>
              <select
                value={form.invoiceId}
                onChange={(e) => setForm({ ...form, invoiceId: e.target.value })}
                className="w-full h-9 px-2.5 text-sm border border-zinc-200 rounded-lg"
              >
                <option value="">No specific invoice</option>
                {invoices
                  .filter((i: any) => !form.clientId || String(i.clientId?._id || i.clientId) === form.clientId)
                  .map((i: any) => (
                    <option key={i._id} value={i._id}>
                      {i.invoiceNumber} — Due {fmtAed(i.remainingAmount)}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Amount (AED)</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-zinc-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Reference</label>
                <input
                  value={form.reference}
                  onChange={(e) => setForm({ ...form, reference: e.target.value })}
                  placeholder="Auth / Receipt #"
                  className="w-full h-9 px-3 text-sm border border-zinc-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="h-9 px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-4 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                {saving ? "Recording..." : "Save Receipt"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
