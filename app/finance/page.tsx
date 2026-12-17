"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  Building2,
  ShieldCheck,
  Coins,
  TrendingUp,
  TrendingDown,
  Receipt,
  AlertTriangle,
  Download,
  Plus,
  RefreshCw,
  ArrowUpRight,
  Send,
  Copy,
  Check,
  CarFront,
  Search,
  X,
  Calendar,
} from "lucide-react";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import { useToast } from "@/components/providers/ToastProvider";

const EXPENSE_CATEGORIES = [
  "Maintenance",
  "Insurance",
  "Salik / Toll Top-up",
  "Parking",
  "Fine Paid (Authority)",
  "Fuel / Detailing",
  "Staff / Office",
  "Registration / RTA",
  "Other",
];

function fmtAed(val?: number | null) {
  return `AED ${Number(val || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function FinanceOverviewPage() {
  const toast = useToast();
  const [days, setDays] = useState("30");
  const [summary, setSummary] = useState<any>(null);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"ledger" | "expenses">("ledger");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Quick Record Expense modal
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expForm, setExpForm] = useState({
    category: "Maintenance",
    title: "",
    amount: "",
    vatAmount: "",
    account: "Cashbox",
    unitId: "",
    reference: "",
    notes: "",
    date: new Date().toISOString().slice(0, 10),
  });
  const [submittingExp, setSubmittingExp] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, expRes, unitRes] = await Promise.all([
        fetch(`/api/finance/summary?days=${days}`, { cache: "no-store" }),
        fetch("/api/finance/expenses", { cache: "no-store" }),
        fetch("/api/units?slim=true", { cache: "no-store" }),
      ]);
      if (sumRes.ok) setSummary(await sumRes.json());
      if (expRes.ok) {
        const expData = await expRes.json();
        setExpenses(expData.expenses || []);
      }
      if (unitRes.ok) {
        const uData = await unitRes.json();
        setUnits(Array.isArray(uData) ? uData : uData.units || []);
      }
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingExp(true);
    try {
      const res = await fetch("/api/finance/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...expForm,
          amount: Number(expForm.amount || 0),
          vatAmount: Number(expForm.vatAmount || 0),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Failed to record expense");
        return;
      }
      toast.success("Operating expense recorded.");
      setShowExpenseModal(false);
      setExpForm({
        category: "Maintenance",
        title: "",
        amount: "",
        vatAmount: "",
        account: "Cashbox",
        unitId: "",
        reference: "",
        notes: "",
        date: new Date().toISOString().slice(0, 10),
      });
      await loadData();
    } finally {
      setSubmittingExp(false);
    }
  };

  const handleRetryAutoCharge = async (invoiceId: string) => {
    const res = await fetch(`/api/finance/invoices/${invoiceId}/auto-charge`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notifyCustomerFirst: false }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.outcome === "Approved") {
      toast.success("Auto-charge approved and receipt sent.");
    } else {
      toast.error(`${data.outcome || "Declined"}: ${data.reason || "Check invoice details."}`);
    }
    await loadData();
  };

  const handleSendPaymentLink = async (invoiceId: string) => {
    const res = await fetch(`/api/finance/invoices/${invoiceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send_notification", noticeKind: "payment_link" }),
    });
    if (res.ok) {
      toast.success("Payment link dispatched via Gmail & WhatsApp.");
      await loadData();
    } else {
      toast.error("Could not send payment link.");
    }
  };

  const copyLink = async (id: string, url?: string) => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    toast.success("Payment link copied.");
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (loading && !summary) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-7 w-56 bg-gray-200 rounded-lg" />
            <div className="h-3.5 w-72 bg-gray-200/80 rounded-lg" />
          </div>
          <div className="h-10 w-36 bg-gray-200 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-card border border-border rounded-2xl h-[130px] p-5">
              <div className="flex justify-between">
                <div className="w-11 h-11 bg-gray-200 rounded-xl mb-3" />
                <div className="w-16 h-7 bg-gray-100 rounded-md" />
              </div>
              <div className="w-24 h-3.5 bg-gray-200 rounded-md mb-2" />
              <div className="w-24 h-7 bg-gray-200 rounded-md" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-card border border-border rounded-2xl h-[170px] p-5" />
          ))}
        </div>
        <div className="bg-card rounded-2xl border border-border h-[360px]" />
      </div>
    );
  }

  const rawLedger: any[] = summary?.recentTransactions || [];
  const q = searchQuery.trim().toLowerCase();
  const filteredRows = (activeTab === "ledger" ? rawLedger : expenses).filter((row: any) => {
    if (!q) return true;
    const hay = [
      row.transactionId,
      row.title,
      row.category,
      row.accountingBucket,
      row.account,
      row.carModel,
      row.clientName,
      row.unitId ? `${row.unitId.make} ${row.unitId.model} ${row.unitId.plate}` : "",
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = filteredRows.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  const sparklines = {
    cash: [18, 22, 19, 25, 29, 27, 32],
    bank: [40, 46, 52, 49, 60, 64, 72],
    deposits: [15, 18, 17, 21, 20, 22, 24],
    receivables: [14, 12, 16, 11, 13, 9, 10],
  };

  return (
    <div className="space-y-6">
      {/* ===== Summary Header (Matches Bookings & Units Pages) ===== */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 animate-fade-in-up">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">
            Finance &amp; UAE VAT Overview
          </h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Treasury accounts, security deposits liability, UAE 5% VAT control, and aged receivables.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex items-center">
            <Calendar size={14} className="absolute left-3 text-text-muted pointer-events-none" />
            <select
              value={days}
              onChange={(e) => setDays(e.target.value)}
              aria-label="Period"
              className="text-xs sm:text-sm border border-border rounded-xl pl-8 pr-3 py-2.5 bg-white text-text-secondary font-medium shadow-xs focus:outline-none focus:ring-2 focus:ring-brand/20 cursor-pointer"
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
              <option value="3650">All Time</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowExpenseModal(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark text-white px-4 sm:px-5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm hover:shadow transition-all cursor-pointer"
          >
            <Plus size={17} />
            <span>Record Expense</span>
          </button>
        </div>
      </div>

      {/* ===== Primary 4 Treasury & Liability StatCards (Blue / Green / Red Theme) ===== */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
        <div className="stagger-1">
          <StatCard
            icon={Wallet}
            label="Cashbox Balance"
            value={fmtAed(summary?.accounts?.cashboxBalance)}
            accentColor="#22C55E"
            sparkData={sparklines.cash}
            href="/finance/payments?tab=received"
          />
        </div>
        <div className="stagger-2">
          <StatCard
            icon={Building2}
            label="Bank Account"
            value={fmtAed(summary?.accounts?.bankAccountBalance)}
            accentColor="#2563EB"
            sparkData={sparklines.bank}
            href="/finance/payments?tab=received"
          />
        </div>
        <div className="stagger-3">
          <StatCard
            icon={ShieldCheck}
            label="Deposits Held (Liability)"
            value={fmtAed(summary?.liabilities?.depositsHeld)}
            accentColor="#0EA5E9"
            sparkData={sparklines.deposits}
            href="/finance/payments?tab=deposits"
          />
        </div>
        <div className="stagger-4">
          <StatCard
            icon={Receipt}
            label="Receivables Due"
            value={fmtAed(summary?.receivables?.totalOutstanding)}
            accentColor="#E53935"
            sparkData={sparklines.receivables}
            href="/finance/invoices?openOnly=true"
          />
        </div>
      </div>

      {/* ===== Profit & Loss + UAE VAT 5% + Aged Receivables ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 animate-fade-in-up stagger-2">
        {/* Operating Profit & Loss */}
        <div className="bg-card rounded-2xl border border-border p-5 shadow-xs card-hover flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-text-primary">
              Operating Cashflow ({days === "3650" ? "All Time" : `${days}d`})
            </h2>
            <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp size={16} />
            </span>
          </div>

          <div className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary flex items-center gap-1.5">
                <TrendingUp size={14} className="text-emerald-600" /> Rental &amp; Fines Collected
              </span>
              <span className="font-semibold text-text-primary">
                {fmtAed(summary?.profitLoss?.periodIncome)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary flex items-center gap-1.5">
                <TrendingDown size={14} className="text-red-600" /> Operating Expenses
              </span>
              <span className="font-semibold text-red-600">
                - {fmtAed(summary?.profitLoss?.periodExpenses)}
              </span>
            </div>
            <div className="pt-2.5 border-t border-border/70 flex items-center justify-between">
              <span className="font-bold text-text-primary">Net Operating Flow</span>
              <span
                className={`font-bold text-sm sm:text-base ${
                  Number(summary?.profitLoss?.periodNetProfit || 0) >= 0
                    ? "text-emerald-700"
                    : "text-red-600"
                }`}
              >
                {fmtAed(summary?.profitLoss?.periodNetProfit)}
              </span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-border/60 flex items-center justify-between text-xs text-text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Coins size={13} className="text-blue-600" /> Customer Credit Liability
            </span>
            <span className="font-semibold text-text-secondary">
              {fmtAed(summary?.liabilities?.customerCredit)}
            </span>
          </div>
        </div>

        {/* UAE VAT Control (5%) */}
        <div className="bg-card rounded-2xl border border-border p-5 shadow-xs card-hover flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-text-primary">UAE VAT Control (5%)</h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              FTA Ready
            </span>
          </div>

          <div className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Output VAT (Taxable Invoices)</span>
              <span className="font-semibold text-text-primary">
                {fmtAed(summary?.vatControl?.vatOutput)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-secondary">Input VAT (Deductible Expenses)</span>
              <span className="font-semibold text-emerald-700">
                - {fmtAed(summary?.vatControl?.vatInput)}
              </span>
            </div>
            <div className="pt-2.5 border-t border-border/70 flex items-center justify-between">
              <span className="font-bold text-text-primary">Estimated Net VAT Payable</span>
              <span className="font-bold text-sm sm:text-base text-text-primary">
                {fmtAed(summary?.vatControl?.vatNetPayable)}
              </span>
            </div>
          </div>

          <div className="pt-2.5 border-t border-border/60 flex items-center justify-between text-xs text-text-muted">
            <span>Deposits Taken / Refunded</span>
            <span className="font-semibold text-text-secondary">
              {fmtAed(summary?.liabilities?.depositsTaken)} / {fmtAed(summary?.liabilities?.depositsRefunded)}
            </span>
          </div>
        </div>

        {/* Aged Receivables & Tolls Recovery */}
        <div className="bg-card rounded-2xl border border-border p-5 shadow-xs card-hover flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-text-primary">Aged Receivables</h2>
            <Link
              href="/finance/invoices?openOnly=true"
              className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-0.5"
            >
              {fmtAed(summary?.receivables?.totalOutstanding)} Due <ArrowUpRight size={13} />
            </Link>
          </div>

          <div className="grid grid-cols-5 gap-1.5 text-center">
            {[
              { label: "Current", val: summary?.receivables?.aging?.current, cls: "text-text-primary" },
              { label: "0-30d", val: summary?.receivables?.aging?.["0-30"], cls: "text-blue-700" },
              { label: "31-60d", val: summary?.receivables?.aging?.["31-60"], cls: "text-blue-800" },
              { label: "61-90d", val: summary?.receivables?.aging?.["61-90"], cls: "text-red-600" },
              { label: "90+d", val: summary?.receivables?.aging?.["90+"], cls: "text-red-700" },
            ].map((b) => (
              <Link
                key={b.label}
                href="/finance/invoices?openOnly=true"
                className="rounded-xl bg-gray-50 hover:bg-gray-100 border border-border/70 p-2 transition-colors"
              >
                <div className="text-[10px] font-semibold text-text-muted">{b.label}</div>
                <div className={`text-xs font-bold mt-1 truncate ${b.cls}`}>
                  {Number(b.val || 0).toLocaleString()}
                </div>
              </Link>
            ))}
          </div>

          <div className="pt-2.5 border-t border-border/60 flex items-center justify-between text-xs">
            <span className="text-text-muted flex items-center gap-1.5">
              <CarFront size={14} className="text-brand" /> Open Tolls &amp; Fines Recovery
            </span>
            <Link href="/tolls-fines" className="font-bold text-brand hover:underline">
              {fmtAed(summary?.tollsAndFines?.pendingRecoveryAmount)} (
              {summary?.tollsAndFines?.pendingRecoveryCount || 0})
            </Link>
          </div>
        </div>
      </div>

      {/* ===== Declined Card Auto-Charge Queue (Only When Items Exist) ===== */}
      {summary?.declinedQueue && summary.declinedQueue.length > 0 && (
        <div className="bg-red-50/70 border border-red-200 rounded-2xl p-4 sm:p-5 space-y-3 animate-fade-in-up">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-red-600 shrink-0" />
              <h3 className="text-sm font-bold text-red-950">
                Card Auto-Charge Follow-Up Queue ({summary.declinedQueue.length})
              </h3>
            </div>
            <span className="text-xs text-red-700">
              Declined, disputed, or missing MIT card authorization
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {summary.declinedQueue.map((item: any) => (
              <div
                key={item._id}
                className="bg-white rounded-xl border border-red-200/80 p-3.5 flex flex-col justify-between gap-2.5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/finance/invoices/${item._id}`}
                      className="text-xs sm:text-sm font-bold text-text-primary hover:text-brand truncate block"
                    >
                      {item.invoiceNumber} • {item.customerName}
                    </Link>
                    <p className="text-[11px] text-text-muted truncate">
                      {item.vehicleLabel || "Rental Invoice"}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 text-[10.5px] font-bold rounded-md bg-red-100 text-red-700 shrink-0">
                    {item.autoChargeStatus} • {fmtAed(item.remainingAmount)}
                  </span>
                </div>
                {item.autoChargeError && (
                  <p className="text-xs text-red-600 line-clamp-2">{item.autoChargeError}</p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleRetryAutoCharge(item._id)}
                    className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RefreshCw size={12} /> Retry Card
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSendPaymentLink(item._id)}
                    className="px-3 py-1.5 text-xs font-semibold bg-brand hover:bg-brand-dark text-white rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Send size={12} /> Send Payment Link
                  </button>
                  {item.paymentLinkUrl && (
                    <button
                      type="button"
                      onClick={() => copyLink(item._id, item.paymentLinkUrl)}
                      className="px-3 py-1.5 text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-text-secondary rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {copiedId === item._id ? (
                        <Check size={12} className="text-emerald-600" />
                      ) : (
                        <Copy size={12} />
                      )}
                      Copy Link
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== Ledger & Expenses Toolbar + Table (Matches Bookings & Clients) ===== */}
      <div className="flex flex-col gap-4 animate-fade-in-up stagger-3">
        {/* Toolbar */}
        <div className="bg-card rounded-xl sm:rounded-2xl border border-border p-3 sm:p-4 shadow-xs sm:shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Tab Switcher */}
          <div className="inline-flex items-center p-1 bg-gray-100 rounded-xl border border-border/70 w-fit">
            <button
              type="button"
              onClick={() => {
                setActiveTab("ledger");
                setCurrentPage(1);
              }}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === "ledger"
                  ? "bg-white text-brand shadow-xs"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Ledger Journal ({rawLedger.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("expenses");
                setCurrentPage(1);
              }}
              className={`px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === "expenses"
                  ? "bg-white text-brand shadow-xs"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              Operating Expenses ({expenses.length})
            </button>
          </div>

          {/* Search + Subtle Export Icon */}
          <div className="flex items-center gap-2 w-full sm:w-auto sm:min-w-[280px]">
            <div className="relative flex-1 max-w-sm">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              />
              <input
                type="text"
                placeholder={
                  activeTab === "ledger"
                    ? "Search ref, client, bucket, account..."
                    : "Search expense, category, vehicle..."
                }
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full text-xs sm:text-sm border border-border rounded-xl pl-10 pr-8 py-2 bg-white text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all shadow-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-0.5 rounded cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <a
              href="/api/finance/summary?export=csv"
              title="Export Ledger CSV"
              className="p-2.5 bg-white hover:bg-gray-50 text-text-muted hover:text-text-primary border border-border rounded-xl shadow-xs transition-colors shrink-0"
            >
              <Download size={16} />
            </a>
          </div>
        </div>

        {/* Table Card */}
        <div className="bg-card rounded-xl sm:rounded-2xl border border-border shadow-xs sm:shadow-sm overflow-hidden card-hover">
          <div className="overflow-x-auto">
            {activeTab === "ledger" ? (
              <table className="w-full text-[11px] sm:text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-border bg-gray-50/75 text-[9.5px] sm:text-[11px] md:text-xs text-text-muted font-semibold uppercase tracking-wider">
                    <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Ref &amp; Date</th>
                    <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Description</th>
                    <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Bucket &amp; Account</th>
                    <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">VAT</th>
                    <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 px-5 text-center">
                        <Wallet size={32} className="text-gray-300 mx-auto mb-3" />
                        <p className="text-sm font-bold text-text-primary">No ledger transactions yet</p>
                        <p className="text-xs text-text-muted mt-1">
                          Transactions populate automatically when contracts are created, delivered, or paid.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((t: any, idx: number) => (
                      <tr
                        key={t._id}
                        className="bg-white hover:bg-gray-50/75 transition-colors animate-fade-in-up"
                        style={{ animationDelay: `${idx * 0.03 + 0.04}s` }}
                      >
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                          <p className="font-medium text-text-secondary text-[11px] sm:text-xs md:text-sm leading-tight">
                            {t.transactionId}
                          </p>
                          <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 leading-tight">
                            {new Date(t.date || t.createdAt).toLocaleDateString("en-GB")}
                          </p>
                        </td>
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4">
                          <p className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm leading-tight">
                            {t.title}
                          </p>
                          {t.carModel && (
                            <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 leading-tight">
                              {t.carModel}
                            </p>
                          )}
                        </td>
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                          <span className="inline-flex px-2 py-0.5 rounded-md border text-[10px] font-semibold bg-blue-50 text-blue-700 border-blue-200 mr-1.5">
                            {t.accountingBucket || t.category}
                          </span>
                          <span className="text-[10.5px] text-text-muted">{t.account || "Cashbox"}</span>
                        </td>
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-right text-text-muted whitespace-nowrap">
                          {fmtAed(t.vatAmount)}
                        </td>
                        <td
                          className={`py-2 sm:py-2.5 px-2.5 sm:px-4 text-right font-semibold whitespace-nowrap ${
                            t.type === "expense" ? "text-red-600" : "text-emerald-700"
                          }`}
                        >
                          {t.type === "expense" ? "-" : "+"} {fmtAed(t.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-[11px] sm:text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-border bg-gray-50/75 text-[9.5px] sm:text-[11px] md:text-xs text-text-muted font-semibold uppercase tracking-wider">
                    <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Ref &amp; Date</th>
                    <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Category &amp; Description</th>
                    <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Vehicle</th>
                    <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Paid From</th>
                    <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Input VAT</th>
                    <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 px-5 text-center">
                        <TrendingDown size={32} className="text-gray-300 mx-auto mb-3" />
                        <p className="text-sm font-bold text-text-primary">No operating expenses recorded</p>
                        <p className="text-xs text-text-muted mt-1">
                          Click &ldquo;Record Expense&rdquo; above to log maintenance, insurance, or fleet bills.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((ex: any, idx: number) => (
                      <tr
                        key={ex._id}
                        className="bg-white hover:bg-gray-50/75 transition-colors animate-fade-in-up"
                        style={{ animationDelay: `${idx * 0.03 + 0.04}s` }}
                      >
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                          <p className="font-medium text-text-secondary text-[11px] sm:text-xs md:text-sm leading-tight">
                            {ex.transactionId}
                          </p>
                          <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 leading-tight">
                            {new Date(ex.date || ex.createdAt).toLocaleDateString("en-GB")}
                          </p>
                        </td>
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4">
                          <p className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm leading-tight">
                            {ex.category}
                          </p>
                          <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 leading-tight">
                            {ex.title}
                          </p>
                        </td>
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-text-secondary">
                          {ex.unitId
                            ? `${ex.unitId.make} ${ex.unitId.model} (${ex.unitId.plate})`
                            : ex.carModel || "General Fleet"}
                        </td>
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-text-secondary whitespace-nowrap">
                          {ex.account}
                        </td>
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-right text-emerald-700 font-medium whitespace-nowrap">
                          {fmtAed(ex.vatAmount)}
                        </td>
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-right font-semibold text-red-600 whitespace-nowrap">
                          - {fmtAed(ex.amount)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>

          <TablePagination
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredRows.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(limit) => {
              setItemsPerPage(limit);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      {/* ===== Record Expense Modal ===== */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <form
            onSubmit={handleSaveExpense}
            className="bg-white rounded-2xl sm:rounded-3xl border border-border max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-text-primary">
                Record Fleet / Operating Expense
              </h3>
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="p-1 text-text-muted hover:text-text-primary rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Category</label>
                <select
                  value={expForm.category}
                  onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs sm:text-sm border border-border rounded-xl bg-white"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Paid From</label>
                <select
                  value={expForm.account}
                  onChange={(e) => setExpForm({ ...expForm, account: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs sm:text-sm border border-border rounded-xl bg-white"
                >
                  <option value="Cashbox">Cashbox</option>
                  <option value="BankAccount">Bank Account</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Description</label>
              <input
                required
                value={expForm.title}
                onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                placeholder="e.g., Service A & Brake Pads"
                className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Total AED</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={expForm.amount}
                  onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                  className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Input VAT AED</label>
                <input
                  type="number"
                  step="0.01"
                  value={expForm.vatAmount}
                  onChange={(e) => setExpForm({ ...expForm, vatAmount: e.target.value })}
                  placeholder="0"
                  className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Date</label>
                <input
                  type="date"
                  value={expForm.date}
                  onChange={(e) => setExpForm({ ...expForm, date: e.target.value })}
                  className="w-full h-9 px-2 text-xs border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Vehicle (Optional)</label>
              <select
                value={expForm.unitId}
                onChange={(e) => setExpForm({ ...expForm, unitId: e.target.value })}
                className="w-full h-9 px-2.5 text-xs sm:text-sm border border-border rounded-xl bg-white"
              >
                <option value="">General Fleet / Office</option>
                {units.map((u: any) => (
                  <option key={u._id} value={u._id}>
                    {u.make} {u.model} ({u.plate})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-text-secondary border border-border rounded-xl hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingExp}
                className="px-4 py-2 text-xs sm:text-sm font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {submittingExp ? "Saving..." : "Save Expense"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
