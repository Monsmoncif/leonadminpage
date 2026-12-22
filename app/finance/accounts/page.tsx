"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Wallet,
  Landmark,
  ArrowLeftRight,
  Search,
  Plus,
  X,
  TrendingUp,
} from "lucide-react";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import { useToast } from "@/components/providers/ToastProvider";

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function CashboxAndBankAccountsPage() {
  const toast = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [accountFilter, setAccountFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  const [showTransfer, setShowTransfer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [transferForm, setTransferForm] = useState({
    fromAccount: "Cashbox",
    amount: "",
    reference: "",
    date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    account: "BankAccount",
    type: "income",
    title: "Opening Balance / Capital Deposit",
    amount: "",
    reference: "",
    date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (accountFilter !== "all") qs.set("account", accountFilter);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/finance/accounts?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [accountFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/finance/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "transfer",
          ...transferForm,
          amount: Number(transferForm.amount || 0),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Transfer failed");
        return;
      }
      toast.success("Internal account transfer recorded.");
      setShowTransfer(false);
      setTransferForm({
        fromAccount: "Cashbox",
        amount: "",
        reference: "",
        date: new Date().toISOString().slice(0, 10),
        notes: "",
      });
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const handleManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/finance/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual",
          ...manualForm,
          amount: Number(manualForm.amount || 0),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Failed to record entry");
        return;
      }
      toast.success("Account entry recorded.");
      setShowManual(false);
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  const transactions = data?.transactions || [];
  const totalPages = Math.max(1, Math.ceil(transactions.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = transactions.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Cashbox &amp; Bank Accounts</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Live balances across office Cashbox (الصندوق) and Bank Account (الحساب البنكي) with instant internal transfers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowManual(true)}
            className="inline-flex items-center gap-1.5 bg-white hover:bg-gray-50 text-text-secondary border border-border px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-2xs cursor-pointer"
          >
            <Plus size={15} /> Opening / Manual Entry
          </button>
          <button
            type="button"
            onClick={() => setShowTransfer(true)}
            className="inline-flex items-center gap-1.5 bg-brand hover:bg-brand-dark text-white px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm cursor-pointer"
          >
            <ArrowLeftRight size={15} /> Transfer Cash ↔ Bank
          </button>
        </div>
      </div>

      {/* Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          icon={Wallet}
          label="Cashbox Balance (الصندوق)"
          value={fmtAed(data?.cashbox?.balance)}
          subtitle={`In: ${fmtAed(data?.cashbox?.totalIn)} • Out: ${fmtAed(data?.cashbox?.totalOut)}`}
          accentColor="#22C55E"
          active={accountFilter === "Cashbox"}
          onClick={() => {
            setAccountFilter((p) => (p === "Cashbox" ? "all" : "Cashbox"));
            setCurrentPage(1);
          }}
        />
        <StatCard
          icon={Landmark}
          label="Bank Account Balance (البنك)"
          value={fmtAed(data?.bankAccount?.balance)}
          subtitle={`In: ${fmtAed(data?.bankAccount?.totalIn)} • Out: ${fmtAed(data?.bankAccount?.totalOut)}`}
          accentColor="#2563EB"
          active={accountFilter === "BankAccount"}
          onClick={() => {
            setAccountFilter((p) => (p === "BankAccount" ? "all" : "BankAccount"));
            setCurrentPage(1);
          }}
        />
        <StatCard
          icon={TrendingUp}
          label="Combined Liquid Cash"
          value={fmtAed(data?.combinedBalance)}
          subtitle={`${transactions.length} ledger movement(s)`}
          accentColor="#0EA5E9"
          active={accountFilter === "all"}
          onClick={() => {
            setAccountFilter("all");
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Filter Bar */}
      <div className="bg-card rounded-2xl border border-border p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-sm w-full">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search reference, title, client, supplier..."
            className="w-full h-9 pl-8 pr-3 text-xs border border-border rounded-xl bg-white outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {[
            { id: "all", label: "All Accounts" },
            { id: "Cashbox", label: "Cashbox" },
            { id: "BankAccount", label: "Bank Account" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setAccountFilter(opt.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                accountFilter === opt.id
                  ? "bg-brand text-white border-brand"
                  : "bg-white text-text-secondary border-border hover:bg-gray-50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border bg-gray-50/75 text-[11px] text-text-muted font-semibold uppercase">
                <th className="text-left py-2.5 px-4">Date &amp; ID</th>
                <th className="text-left py-2.5 px-4">Description</th>
                <th className="text-left py-2.5 px-4">Bucket</th>
                <th className="text-left py-2.5 px-4">Account</th>
                <th className="text-right py-2.5 px-4">In (+)</th>
                <th className="text-right py-2.5 px-4">Out (−)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {loading && transactions.length === 0 ? (
                [1, 2, 3].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="py-4 px-4"><div className="h-8 bg-gray-100 rounded-lg" /></td>
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-text-muted">
                    No cashbox or bank account movements recorded yet.
                  </td>
                </tr>
              ) : (
                paginated.map((t: any) => (
                  <tr key={t._id} className="bg-white hover:bg-gray-50/75">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-semibold text-text-primary">
                        {new Date(t.date).toLocaleDateString("en-GB")}
                      </div>
                      <div className="text-[10px] font-mono text-text-muted">{t.transactionId}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-text-primary">{t.title}</div>
                      <div className="text-[11px] text-text-muted">
                        {t.reference || t.category}
                        {t.carModel ? ` • ${t.carModel}` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded bg-gray-100 text-text-secondary text-[10px] font-bold">
                        {t.accountingBucket || t.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                          t.account === "BankAccount"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {t.account === "BankAccount" ? "Bank Account" : "Cashbox"}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                      {t.type === "income" ? `+${fmtAed(t.amount)}` : "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-red-600 whitespace-nowrap">
                      {t.type === "expense" ? `−${fmtAed(t.amount)}` : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          currentPage={safePage}
          totalPages={totalPages}
          totalItems={transactions.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(limit) => {
            setItemsPerPage(limit);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Transfer Modal */}
      {showTransfer && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleTransfer}
            className="bg-white rounded-2xl border border-border max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                <ArrowLeftRight size={17} className="text-blue-600" /> Internal Transfer (Cashbox ↔ Bank)
              </h3>
              <button type="button" onClick={() => setShowTransfer(false)} className="p-1 text-text-muted cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Direction</label>
              <select
                value={transferForm.fromAccount}
                onChange={(e) => setTransferForm({ ...transferForm, fromAccount: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
              >
                <option value="Cashbox">Cashbox → Bank Account (إيداع كاش بالبنك)</option>
                <option value="BankAccount">Bank Account → Cashbox (سحب من البنك للصندوق)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Amount (AED) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={transferForm.amount}
                  onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Date</label>
                <input
                  type="date"
                  value={transferForm.date}
                  onChange={(e) => setTransferForm({ ...transferForm, date: e.target.value })}
                  className="w-full h-9 px-3 text-xs border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Bank Slip / Reference</label>
              <input
                value={transferForm.reference}
                onChange={(e) => setTransferForm({ ...transferForm, reference: e.target.value })}
                placeholder="Optional slip number"
                className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowTransfer(false)}
                className="px-4 py-2 text-xs font-semibold text-text-secondary border border-border rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Recording..." : "Execute Transfer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Opening Balance / Entry Modal */}
      {showManual && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleManual}
            className="bg-white rounded-2xl border border-border max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Opening Balance / Manual Entry</h3>
              <button type="button" onClick={() => setShowManual(false)} className="p-1 text-text-muted cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Account</label>
                <select
                  value={manualForm.account}
                  onChange={(e) => setManualForm({ ...manualForm, account: e.target.value })}
                  className="w-full h-9 px-3 text-xs border border-border rounded-xl bg-white"
                >
                  <option value="Cashbox">Cashbox</option>
                  <option value="BankAccount">Bank Account</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Type</label>
                <select
                  value={manualForm.type}
                  onChange={(e) => setManualForm({ ...manualForm, type: e.target.value })}
                  className="w-full h-9 px-3 text-xs border border-border rounded-xl bg-white"
                >
                  <option value="income">Deposit / Opening In (+)</option>
                  <option value="expense">Withdrawal / Adjustment (−)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Description *</label>
              <input
                required
                value={manualForm.title}
                onChange={(e) => setManualForm({ ...manualForm, title: e.target.value })}
                className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Amount (AED) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={manualForm.amount}
                  onChange={(e) => setManualForm({ ...manualForm, amount: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Date</label>
                <input
                  type="date"
                  value={manualForm.date}
                  onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })}
                  className="w-full h-9 px-3 text-xs border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowManual(false)}
                className="px-4 py-2 text-xs font-semibold text-text-secondary border border-border rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Saving..." : "Save Entry"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
