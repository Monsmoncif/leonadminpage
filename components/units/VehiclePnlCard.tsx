"use client";

import { useCallback, useEffect, useState } from "react";
import { TrendingUp, Plus, X, Receipt, DollarSign } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function VehiclePnlCard({ unitId }: { unitId: string }) {
  const toast = useToast();
  const [pnl, setPnl] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    category: "Maintenance",
    amount: "",
    vatAmount: "",
    account: "Cashbox",
    date: new Date().toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/units/${unitId}/pnl`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setPnl(d.pnl || null);
      }
    } finally {
      setLoading(false);
    }
  }, [unitId]);

  useEffect(() => {
    if (unitId) void load();
  }, [unitId, load]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/finance/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          unitId,
          amount: Number(form.amount || 0),
          vatAmount: Number(form.vatAmount || 0),
        }),
      });
      if (!res.ok) {
        toast.error("Failed to log vehicle expense");
        return;
      }
      toast.success("Vehicle expense added to P&L.");
      setShowAdd(false);
      setForm({
        title: "",
        category: "Maintenance",
        amount: "",
        vatAmount: "",
        account: "Cashbox",
        date: new Date().toISOString().slice(0, 10),
      });
      await load();
    } finally {
      setSaving(false);
    }
  };

  if (loading || !pnl) {
    return (
      <div className="bg-card rounded-2xl border border-border p-5 animate-pulse">
        <div className="h-5 w-48 bg-gray-200 rounded mb-3" />
        <div className="grid grid-cols-3 gap-3">
          <div className="h-16 bg-gray-100 rounded-xl" />
          <div className="h-16 bg-gray-100 rounded-xl" />
          <div className="h-16 bg-gray-100 rounded-xl" />
        </div>
      </div>
    );
  }

  const isProfitable = Number(pnl.netProfit || 0) >= 0;

  return (
    <div className="bg-card rounded-2xl border border-border p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-text-primary flex items-center gap-2">
            <TrendingUp size={17} className="text-emerald-600" />
            Vehicle P&amp;L (صافي ربح السيارة)
          </h3>
          <p className="text-[11px] text-text-muted mt-0.5">
            {pnl.contractsCount} contract(s) • {pnl.totalRentalDays} rental day(s) • Avg {fmtAed(pnl.avgRevenuePerDay)}/day
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold cursor-pointer"
        >
          <Plus size={13} /> Log Expense
        </button>
      </div>

      {/* 4 Key Figures */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
          <div className="text-[10px] font-bold uppercase text-emerald-700">Rental Revenue</div>
          <div className="text-sm sm:text-base font-extrabold text-emerald-950 mt-0.5">
            {fmtAed(pnl.totalRevenue)}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-red-50/70 border border-red-200">
          <div className="text-[10px] font-bold uppercase text-red-700">Total Costs</div>
          <div className="text-sm sm:text-base font-extrabold text-red-900 mt-0.5">
            {fmtAed(pnl.totalCosts)}
          </div>
        </div>
        <div
          className={`p-3 rounded-xl border ${
            isProfitable
              ? "bg-blue-50/70 border-blue-200"
              : "bg-red-50 border-red-300"
          }`}
        >
          <div className="text-[10px] font-bold uppercase text-blue-800">Net Profit</div>
          <div
            className={`text-sm sm:text-base font-extrabold mt-0.5 ${
              isProfitable ? "text-blue-950" : "text-red-700"
            }`}
          >
            {fmtAed(pnl.netProfit)}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-gray-50 border border-border">
          <div className="text-[10px] font-bold uppercase text-text-muted">Profit Margin</div>
          <div className="text-sm sm:text-base font-extrabold text-text-primary mt-0.5">
            {pnl.profitMarginPct}%
          </div>
        </div>
      </div>

      {/* Expense Breakdown */}
      {pnl.expensesByCategory && pnl.expensesByCategory.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-border/70">
          <div className="text-[11px] font-bold uppercase text-text-muted flex items-center gap-1">
            <Receipt size={12} /> Cost Breakdown by Category
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {pnl.expensesByCategory.map((c: any) => (
              <div key={c.category} className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-gray-50 text-xs">
                <span className="font-medium text-text-secondary">{c.category}</span>
                <span className="font-bold text-red-600">{fmtAed(c.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Add Vehicle Expense Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleAddExpense}
            className="bg-white rounded-2xl border border-border max-w-md w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-text-primary flex items-center gap-1.5">
                <DollarSign size={15} className="text-red-600" /> Log Expense for This Vehicle
              </h4>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1 text-text-muted cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Description *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., 10,000km Oil & Filter Service"
                className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs border border-border rounded-xl bg-white"
                >
                  <option value="Maintenance">Maintenance</option>
                  <option value="Fuel">Fuel</option>
                  <option value="Insurance">Insurance</option>
                  <option value="Detailing & Wash">Detailing &amp; Wash</option>
                  <option value="Parts & Tires">Parts &amp; Tires</option>
                  <option value="RTA & Registration">RTA &amp; Registration</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Paid From</label>
                <select
                  value={form.account}
                  onChange={(e) => setForm({ ...form, account: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs border border-border rounded-xl bg-white"
                >
                  <option value="Cashbox">Cashbox</option>
                  <option value="BankAccount">Bank Account</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Amount (AED) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => {
                    const v = e.target.value;
                    const n = parseFloat(v) || 0;
                    setForm({
                      ...form,
                      amount: v,
                      vatAmount: n > 0 ? (Math.round((n - n / 1.05) * 100) / 100).toString() : "0",
                    });
                  }}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Input VAT (AED)</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.vatAmount}
                  onChange={(e) => setForm({ ...form, vatAmount: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3.5 py-2 text-xs font-semibold text-text-secondary border border-border rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-3.5 py-2 text-xs font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Expense"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
