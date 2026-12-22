"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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
  Receipt,
  FileSpreadsheet,
  X,
  ExternalLink,
} from "lucide-react";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import { useToast } from "@/components/providers/ToastProvider";

const TABS = [
  { id: "all", label: "All Entries" },
  { id: "received", label: "Payments Received" },
  { id: "deposits", label: "Deposits Ledger" },
  { id: "from_deposit", label: "From Deposit" },
  { id: "from_credit", label: "From Credit" },
  { id: "refunded", label: "Refunded" },
  { id: "voided", label: "Voided" },
];

const CATEGORY_BADGES: Record<string, string> = {
  Rental: "bg-emerald-50 text-emerald-700 border-emerald-200",
  TollsAndFines: "bg-blue-50 text-blue-700 border-blue-200",
  DepositTaken: "bg-blue-50 text-blue-700 border-blue-200",
  DepositRefund: "bg-red-50 text-red-700 border-red-200",
  CustomerCredit: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Damage: "bg-red-50 text-red-700 border-red-200",
};

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export default function PaymentsPage() {
  const toast = useToast();
  const [tab, setTab] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [payments, setPayments] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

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

  const [voidTarget, setVoidTarget] = useState<{ id: string; receiptNumber: string } | null>(null);
  const [voidReason, setVoidReason] = useState("Entered by mistake");
  const [voiding, setVoiding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ tab });
      if (methodFilter !== "all") qs.set("method", methodFilter);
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
  }, [tab, methodFilter, search]);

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
        toast.error(err.error || "Failed to save payment");
        return;
      }
      toast.success("Payment receipt recorded successfully.");
      setShowAdd(false);
      setForm({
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
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    setVoiding(true);
    try {
      const res = await fetch(`/api/finance/payments/${voidTarget.id}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: voidReason.trim() || "Entered by mistake" }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Could not void receipt");
        return;
      }
      toast.success(`Receipt ${voidTarget.receiptNumber} voided.`);
      setVoidTarget(null);
      setVoidReason("Entered by mistake");
      await load();
    } finally {
      setVoiding(false);
    }
  };

  const buildExportUrl = (fmt: "xlsx" | "csv") => {
    const qs = new URLSearchParams({ tab, export: fmt });
    if (methodFilter !== "all") qs.set("method", methodFilter);
    if (search.trim()) qs.set("search", search.trim());
    return `/api/finance/payments?${qs.toString()}`;
  };

  const totalPages = Math.max(1, Math.ceil(payments.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = useMemo(
    () => payments.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage),
    [payments, safePage, itemsPerPage]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 animate-fade-in-up">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Payments &amp; Security Deposits</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Official payment receipts (R-#), security deposit holdings &amp; refunds (RF-#), and credit applications.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={buildExportUrl("xlsx")}
            className="inline-flex items-center justify-center gap-1.5 bg-white hover:bg-gray-50 text-text-secondary border border-border px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-2xs transition-all"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span>Export Excel</span>
          </a>
          <button
            type="button"
            onClick={openModal}
            className="inline-flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark text-white px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Payment</span>
          </button>
        </div>
      </div>

      {/* 4 Primary StatCards (Matching Leon Dashboard / Tax Invoices) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
        <StatCard
          icon={ArrowDownLeft}
          label="Operating Receipts"
          value={fmtAed(summary?.totalInflows)}
          accentColor="#22C55E"
          active={tab === "received"}
          onClick={() => {
            setTab((p) => (p === "received" ? "all" : "received"));
            setCurrentPage(1);
          }}
        />
        <StatCard
          icon={ShieldCheck}
          label="Deposits Taken"
          value={fmtAed(summary?.depositsCollected)}
          accentColor="#2563EB"
          active={tab === "deposits"}
          onClick={() => {
            setTab((p) => (p === "deposits" ? "all" : "deposits"));
            setCurrentPage(1);
          }}
        />
        <StatCard
          icon={ArrowUpRight}
          label="Deposits Refunded"
          value={fmtAed(summary?.depositsRefunded)}
          accentColor="#0EA5E9"
        />
        <StatCard
          icon={Coins}
          label="Total Refunds Out"
          value={fmtAed(summary?.totalRefunds)}
          accentColor="#E53935"
          active={tab === "refunded"}
          onClick={() => {
            setTab((p) => (p === "refunded" ? "all" : "refunded"));
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Toolbar: Search, Method Filter + Clean View Filter Strip */}
      <div className="bg-card rounded-2xl border border-border p-3.5 shadow-xs space-y-3 animate-fade-in-up stagger-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search receipt R-#, customer, invoice #, plate, author..."
              className="w-full h-9 pl-9 pr-8 text-xs sm:text-sm bg-white border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <select
            value={methodFilter}
            onChange={(e) => {
              setMethodFilter(e.target.value);
              setCurrentPage(1);
            }}
            className="h-9 px-3 text-xs font-medium border border-border rounded-xl bg-white focus:outline-none focus:border-brand"
          >
            <option value="all">All Methods</option>
            <option value="Cash">Cash (Cashbox)</option>
            <option value="Card">Card POS (Bank)</option>
            <option value="BankTransfer">Bank Transfer</option>
            <option value="FromDeposit">From Deposit</option>
            <option value="FromCredit">From Credit</option>
            <option value="Crypto">Crypto</option>
          </select>
        </div>

        {/* Clean Ledger View Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/60">
          <span className="text-[11px] font-bold uppercase text-text-muted mr-1">Ledger:</span>
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                  active
                    ? "bg-brand text-white border-brand shadow-2xs"
                    : "bg-surface/70 text-text-secondary border-border/80 hover:bg-white hover:text-text-primary"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Payments Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/75 border-b border-border text-[11px] font-semibold text-text-muted uppercase tracking-wider">
                <th className="py-3 px-4">Receipt #</th>
                <th className="py-3 px-4">Customer &amp; Invoice</th>
                <th className="py-3 px-4">Category &amp; Method</th>
                <th className="py-3 px-4">Account</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50 text-xs sm:text-sm">
              {loading && payments.length === 0 ? (
                [1, 2, 3, 4].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="py-4 px-4">
                      <div className="h-8 bg-gray-100 rounded-lg" />
                    </td>
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <CreditCard className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-sm font-bold text-text-primary">No receipts found in this view</p>
                    <p className="text-xs text-text-muted mt-0.5">
                      Record a rental payment, security deposit holding, or deposit refund to see ledger entries here.
                    </p>
                  </td>
                </tr>
              ) : (
                paginated.map((p: any) => (
                  <tr
                    key={p._id}
                    className={`bg-white hover:bg-gray-50/75 transition-colors ${p.status === "Voided" ? "opacity-55" : ""}`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-text-primary flex items-center gap-1.5">
                        <Receipt className="w-3.5 h-3.5 text-text-muted shrink-0" />
                        <span className="font-mono">{p.receiptNumber}</span>
                        {p.status === "Voided" && (
                          <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
                            VOID
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-text-muted mt-0.5">
                        {new Date(p.paidAt || p.createdAt).toLocaleDateString("en-GB")}
                        {p.authorName ? ` • ${p.authorName}` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-text-primary flex items-center gap-1.5">
                        <span>{p.clientId?.name || p.clientName || "Walk-in / Client"}</span>
                        {p.clientId?._id && (
                          <Link
                            href={`/clients/${p.clientId._id}`}
                            className="text-blue-600 hover:underline inline-flex items-center"
                            title="Open customer profile"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                      <div className="text-[11px] text-text-muted mt-0.5">
                        {p.invoiceId?.invoiceNumber ? (
                          <Link href={`/finance/invoices/${p.invoiceId._id}`} className="text-blue-600 font-semibold hover:underline">
                            {p.invoiceId.invoiceNumber}
                          </Link>
                        ) : (
                          <span>Standalone entry</span>
                        )}
                        {p.unitId ? ` • ${p.unitId.make} ${p.unitId.model} (${p.unitId.plate})` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                            CATEGORY_BADGES[p.category] || "bg-gray-100 text-text-secondary border-border"
                          }`}
                        >
                          {p.category}
                        </span>
                      </div>
                      <div className="text-[11px] text-text-muted mt-0.5">
                        {p.method}
                        {p.cardLast4 ? ` •••• ${p.cardLast4}` : ""}
                        {p.reference ? ` • Ref: ${p.reference}` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="inline-flex px-2 py-0.5 rounded-md border border-border bg-surface/80 text-[11px] font-semibold text-text-secondary">
                        {p.depositTo || "Cashbox"}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-bold whitespace-nowrap ${
                        p.status === "Voided"
                          ? "text-text-muted line-through"
                          : p.direction === "refund"
                          ? "text-red-600"
                          : "text-emerald-700"
                      }`}
                    >
                      {p.direction === "refund" ? "-" : "+"} {fmtAed(p.amount)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/finance/receipts/${p._id}/print`}
                          target="_blank"
                          title="Print Receipt PDF"
                          className="p-1.5 rounded-lg border border-border text-text-secondary hover:bg-gray-100 transition-colors"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </Link>
                        {p.status !== "Voided" && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget({ id: p._id, receiptNumber: p.receiptNumber });
                              setVoidReason("Entered by mistake");
                            }}
                            title="Void Receipt"
                            className="p-1.5 rounded-lg border border-border text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {payments.length > 0 && (
              <tfoot>
                <tr className="bg-gray-50/75 border-t-2 border-border text-xs font-extrabold text-text-primary">
                  <td colSpan={4} className="py-3 px-4">
                    Summary ({summary?.count || payments.length} receipt(s))
                  </td>
                  <td colSpan={2} className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                    <span className="text-emerald-700">Inflows: {fmtAed(summary?.totalInflows)}</span>
                    <span className="text-blue-700">Deposits: {fmtAed(summary?.depositsCollected)}</span>
                    <span className="text-red-600">Refunds: {fmtAed(summary?.totalRefunds)}</span>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        <TablePagination
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={payments.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={setItemsPerPage}
          itemLabel="receipts"
        />
      </div>

      {/* Record Receipt / Deposit Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-2xl border border-border max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-brand" />
                Record Receipt / Deposit Transaction
              </h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1 text-text-muted hover:text-text-primary rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Category *</label>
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
                  className="w-full h-9 px-2.5 text-xs sm:text-sm border border-border rounded-xl bg-white"
                >
                  <option value="Rental">Rental Payment</option>
                  <option value="TollsAndFines">Tolls &amp; Fines Payment</option>
                  <option value="DepositTaken">Take Security Deposit</option>
                  <option value="DepositRefund">Refund Security Deposit</option>
                  <option value="CustomerCredit">Add Customer Credit</option>
                  <option value="Damage">Damage Payment</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Method *</label>
                <select
                  value={form.method}
                  onChange={(e) => setForm({ ...form, method: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs sm:text-sm border border-border rounded-xl bg-white"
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
              <label className="block text-xs font-semibold text-text-secondary mb-1">Customer *</label>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value, invoiceId: "" })}
                className="w-full h-9 px-2.5 text-xs sm:text-sm border border-border rounded-xl bg-white"
              >
                <option value="">Select client...</option>
                {clients.map((c: any) => (
                  <option key={c._id} value={c._id}>{c.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">
                Allocate to Open Invoice (Optional)
              </label>
              <select
                value={form.invoiceId}
                onChange={(e) => setForm({ ...form, invoiceId: e.target.value })}
                className="w-full h-9 px-2.5 text-xs sm:text-sm border border-border rounded-xl bg-white"
              >
                <option value="">No specific invoice</option>
                {invoices
                  .filter(
                    (i: any) =>
                      Number(i.remainingAmount || 0) > 0 &&
                      (!form.clientId || String(i.clientId?._id || i.clientId) === form.clientId)
                  )
                  .map((i: any) => (
                    <option key={i._id} value={i._id}>
                      {i.invoiceNumber} — Due {fmtAed(i.remainingAmount)}
                    </option>
                  ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Amount (AED) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="0.00"
                  className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Reference</label>
                <input
                  value={form.reference}
                  onChange={(e) => setForm({ ...form, reference: e.target.value })}
                  placeholder="Auth / Transfer / Receipt #"
                  className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Notes</label>
              <input
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional note..."
                className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
              />
            </div>

            {form.invoiceId && (
              <label className="flex items-center gap-2 text-xs font-medium text-text-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.sendReceipt}
                  onChange={(e) => setForm({ ...form, sendReceipt: e.target.checked })}
                  className="rounded border-border"
                />
                Send official receipt via WhatsApp &amp; Gmail immediately
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="h-9 px-4 text-xs font-semibold text-text-secondary border border-border rounded-xl hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-4 text-xs font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {saving ? "Recording..." : "Save Receipt"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Void Confirmation Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmVoid}
            className="bg-white rounded-2xl border border-border max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                <Ban className="w-5 h-5 text-red-600" />
                Void Receipt {voidTarget.receiptNumber}
              </h3>
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="p-1 text-text-muted hover:text-text-primary rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-text-secondary">
              Reverses this payment entry from the ledger and recalculates any linked invoice balance.
            </p>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Void Reason *</label>
              <input
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason for voiding this receipt..."
                className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="h-9 px-4 text-xs font-semibold text-text-secondary border border-border rounded-xl hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={voiding}
                className="h-9 px-4 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {voiding ? "Voiding..." : "Confirm Void"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
