"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Receipt,
  Building2,
  Plus,
  Search,
  Trash2,
  X,
  Wallet,
  Landmark,
  Percent,
  Car,
} from "lucide-react";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import { useToast } from "@/components/providers/ToastProvider";

const EXPENSE_CATEGORIES = [
  "Maintenance",
  "Fuel",
  "Insurance",
  "Detailing & Wash",
  "Parts & Tires",
  "RTA & Registration",
  "Office & Rent",
  "Marketing",
  "Salary",
  "Other",
];

const SUPPLIER_CATEGORIES = [
  "Maintenance & Garage",
  "Fuel",
  "Insurance",
  "Detailing & Wash",
  "Parts & Tires",
  "RTA & Licensing",
  "Office & Rent",
  "Other",
];

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function ExpensesAndSuppliersPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"expenses" | "suppliers">("expenses");
  const [expenses, setExpenses] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [totals, setTotals] = useState({ totalAmount: 0, totalVatInput: 0, cashboxTotal: 0, bankTotal: 0 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Add Expense Modal
  const [showExpModal, setShowExpModal] = useState(false);
  const [savingExp, setSavingExp] = useState(false);
  const [expForm, setExpForm] = useState({
    title: "",
    category: "Maintenance",
    amount: "",
    includeVat: true,
    vatAmount: "",
    account: "Cashbox",
    unitId: "",
    supplierId: "",
    reference: "",
    date: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  // Add Supplier Modal
  const [showSupModal, setShowSupModal] = useState(false);
  const [savingSup, setSavingSup] = useState(false);
  const [supForm, setSupForm] = useState({
    name: "",
    category: "Maintenance & Garage",
    trn: "",
    phone: "",
    email: "",
    address: "",
    notes: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (catFilter !== "all") qs.set("category", catFilter);

      const [expRes, supRes] = await Promise.all([
        fetch(`/api/finance/expenses?${qs.toString()}`, { cache: "no-store" }),
        fetch(`/api/finance/suppliers?search=${encodeURIComponent(search.trim())}`, { cache: "no-store" }),
      ]);
      if (expRes.ok) {
        const d = await expRes.json();
        setExpenses(d.expenses || []);
        setTotals({
          totalAmount: d.totalAmount || 0,
          totalVatInput: d.totalVatInput || 0,
          cashboxTotal: d.cashboxTotal || 0,
          bankTotal: d.bankTotal || 0,
        });
      }
      if (supRes.ok) {
        const sd = await supRes.json();
        setSuppliers(sd.suppliers || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, catFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const openExpenseModal = async () => {
    setShowExpModal(true);
    if (units.length === 0) {
      const res = await fetch("/api/units");
      if (res.ok) {
        const d = await res.json();
        setUnits(d.units || (Array.isArray(d) ? d : []));
      }
    }
  };

  const handleAmountChange = (val: string, includeVat = expForm.includeVat) => {
    const num = parseFloat(val) || 0;
    const autoVat = includeVat && num > 0 ? (Math.round((num - num / 1.05) * 100) / 100).toString() : "0";
    setExpForm((prev) => ({ ...prev, amount: val, includeVat, vatAmount: autoVat }));
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingExp(true);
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
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Failed to record expense");
        return;
      }
      toast.success("Operating expense recorded.");
      setShowExpModal(false);
      setExpForm({
        title: "",
        category: "Maintenance",
        amount: "",
        includeVat: true,
        vatAmount: "",
        account: "Cashbox",
        unitId: "",
        supplierId: "",
        reference: "",
        date: new Date().toISOString().slice(0, 10),
        notes: "",
      });
      await loadAll();
    } finally {
      setSavingExp(false);
    }
  };

  const handleVoidExpense = async (id: string) => {
    const res = await fetch(`/api/finance/expenses/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Expense voided.");
      await loadAll();
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSup(true);
    try {
      const res = await fetch("/api/finance/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(supForm),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Failed to add supplier");
        return;
      }
      toast.success(`Supplier ${supForm.name} added.`);
      setShowSupModal(false);
      setSupForm({
        name: "",
        category: "Maintenance & Garage",
        trn: "",
        phone: "",
        email: "",
        address: "",
        notes: "",
      });
      await loadAll();
    } finally {
      setSavingSup(false);
    }
  };

  const handleDeleteSupplier = async (id: string) => {
    const res = await fetch(`/api/finance/suppliers/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Supplier removed.");
      await loadAll();
    }
  };

  const activeList = activeTab === "expenses" ? expenses : suppliers;
  const totalPages = Math.max(1, Math.ceil(activeList.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = activeList.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Expenses &amp; Suppliers</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Track maintenance, fuel, insurance, Input VAT (5%), suppliers with TRN, and per-vehicle operating costs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSupModal(true)}
            className="inline-flex items-center gap-1.5 bg-white hover:bg-gray-50 text-text-secondary border border-border px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-2xs cursor-pointer"
          >
            <Building2 size={15} className="text-blue-600" /> Add Supplier
          </button>
          <button
            type="button"
            onClick={openExpenseModal}
            className="inline-flex items-center gap-1.5 bg-brand hover:bg-brand-dark text-white px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm cursor-pointer"
          >
            <Plus size={16} /> Record Expense
          </button>
        </div>
      </div>

      {/* StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Receipt} label="Total Expenses" value={fmtAed(totals.totalAmount)} accentColor="#E53935" />
        <StatCard icon={Percent} label="Recoverable Input VAT" value={fmtAed(totals.totalVatInput)} accentColor="#22C55E" />
        <StatCard icon={Wallet} label="Paid from Cashbox" value={fmtAed(totals.cashboxTotal)} accentColor="#2563EB" />
        <StatCard icon={Landmark} label="Paid from Bank" value={fmtAed(totals.bankTotal)} accentColor="#0EA5E9" />
      </div>

      {/* Tabs + Filters */}
      <div className="bg-card rounded-2xl border border-border p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-gray-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => {
              setActiveTab("expenses");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              activeTab === "expenses" ? "bg-white text-text-primary shadow-2xs" : "text-text-secondary"
            }`}
          >
            Operating Expenses ({expenses.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("suppliers");
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all ${
              activeTab === "suppliers" ? "bg-white text-text-primary shadow-2xs" : "text-text-secondary"
            }`}
          >
            Suppliers ({suppliers.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search title, supplier, car..."
              className="w-full h-9 pl-8 pr-3 text-xs border border-border rounded-xl bg-white outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
          {activeTab === "expenses" && (
            <select
              value={catFilter}
              onChange={(e) => {
                setCatFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 px-3 text-xs font-medium border border-border rounded-xl bg-white"
            >
              <option value="all">All Categories</option>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          {activeTab === "expenses" ? (
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/75 text-[11px] text-text-muted font-semibold uppercase">
                  <th className="text-left py-2.5 px-4">Date &amp; Ref</th>
                  <th className="text-left py-2.5 px-4">Expense &amp; Category</th>
                  <th className="text-left py-2.5 px-4">Vehicle / Supplier</th>
                  <th className="text-left py-2.5 px-4">Account</th>
                  <th className="text-right py-2.5 px-4">Input VAT</th>
                  <th className="text-right py-2.5 px-4">Total (AED)</th>
                  <th className="text-right py-2.5 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {loading && expenses.length === 0 ? (
                  [1, 2, 3].map((i) => (
                    <tr key={i} className="animate-pulse">
                      <td colSpan={7} className="py-4 px-4"><div className="h-8 bg-gray-100 rounded-lg" /></td>
                    </tr>
                  ))
                ) : paginated.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-xs text-text-muted">
                      No operating expenses recorded yet. Link expenses to a car to see its live Vehicle P&amp;L.
                    </td>
                  </tr>
                ) : (
                  paginated.map((ex: any) => (
                    <tr key={ex._id} className="bg-white hover:bg-gray-50/75">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-text-primary">
                          {new Date(ex.date).toLocaleDateString("en-GB")}
                        </div>
                        <div className="text-[10px] font-mono text-text-muted">{ex.reference || ex.transactionId}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-text-primary">{ex.title}</div>
                        <span className="inline-flex px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold mt-0.5">
                          {ex.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {ex.unitId ? (
                          <Link href={`/units/${ex.unitId._id}`} className="font-semibold text-blue-600 hover:underline flex items-center gap-1">
                            <Car size={12} /> {ex.unitId.make} {ex.unitId.model} ({ex.unitId.plate})
                          </Link>
                        ) : (
                          <span className="text-text-muted">General Office</span>
                        )}
                        {(ex.supplierId?.name || ex.supplierName) && (
                          <div className="text-[11px] text-text-muted mt-0.5">
                            Supplier: {ex.supplierId?.name || ex.supplierName}
                            {ex.supplierId?.trn ? ` (TRN ${ex.supplierId.trn})` : ""}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                          ex.account === "BankAccount"
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}>
                          {ex.account === "BankAccount" ? "Bank Account" : "Cashbox"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right text-xs text-emerald-700 font-semibold whitespace-nowrap">
                        {Number(ex.vatAmount || 0) > 0 ? fmtAed(ex.vatAmount) : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-red-600 whitespace-nowrap">
                        {fmtAed(ex.amount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleVoidExpense(ex._id)}
                          className="p-1.5 text-text-muted hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                          title="Void expense"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/75 text-[11px] text-text-muted font-semibold uppercase">
                  <th className="text-left py-2.5 px-4">Supplier Name</th>
                  <th className="text-left py-2.5 px-4">Category</th>
                  <th className="text-left py-2.5 px-4">UAE TRN</th>
                  <th className="text-left py-2.5 px-4">Contact</th>
                  <th className="text-right py-2.5 px-4">Total Spend</th>
                  <th className="text-right py-2.5 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-xs text-text-muted">
                      No suppliers added yet. Add garages, insurance providers, and detailing vendors.
                    </td>
                  </tr>
                ) : (
                  paginated.map((s: any) => (
                    <tr key={s._id} className="bg-white hover:bg-gray-50/75">
                      <td className="py-3 px-4 font-semibold text-text-primary">{s.name}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
                          {s.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-text-secondary">{s.trn || "—"}</td>
                      <td className="py-3 px-4 text-xs text-text-secondary">
                        <div>{s.phone || "—"}</div>
                        {s.email && <div className="text-[11px] text-text-muted">{s.email}</div>}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-text-primary whitespace-nowrap">
                        {fmtAed(s.totalSpend)}
                        <div className="text-[10px] font-normal text-text-muted">{s.expenseCount || 0} bills</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteSupplier(s._id)}
                          className="p-1.5 text-text-muted hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                          title="Delete supplier"
                        >
                          <Trash2 size={14} />
                        </button>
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
          totalItems={activeList.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(limit) => {
            setItemsPerPage(limit);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Record Expense Modal */}
      {showExpModal && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateExpense}
            className="bg-white rounded-2xl border border-border max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Record Operating Expense</h3>
              <button type="button" onClick={() => setShowExpModal(false)} className="p-1 text-text-muted cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Description *</label>
                <input
                  required
                  value={expForm.title}
                  onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                  placeholder="e.g., Brake pads + oil service"
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Category</label>
                <select
                  value={expForm.category}
                  onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                  className="w-full h-9 px-2.5 text-sm border border-border rounded-xl bg-white"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Total Amount (AED) *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={expForm.amount}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Input VAT (AED)</label>
                <input
                  type="number"
                  step="0.01"
                  value={expForm.vatAmount}
                  onChange={(e) => setExpForm({ ...expForm, vatAmount: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Date</label>
                <input
                  type="date"
                  value={expForm.date}
                  onChange={(e) => setExpForm({ ...expForm, date: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-text-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={expForm.includeVat}
                onChange={(e) => handleAmountChange(expForm.amount, e.target.checked)}
              />
              Auto-extract 5% UAE Input VAT from total (tax invoice from VAT-registered supplier)
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Vehicle (for P&amp;L)</label>
                <select
                  value={expForm.unitId}
                  onChange={(e) => setExpForm({ ...expForm, unitId: e.target.value })}
                  className="w-full h-9 px-2 text-xs border border-border rounded-xl bg-white"
                >
                  <option value="">General Office</option>
                  {units.map((u: any) => (
                    <option key={u._id} value={u._id}>{u.make} {u.model} ({u.plate})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Supplier</label>
                <select
                  value={expForm.supplierId}
                  onChange={(e) => setExpForm({ ...expForm, supplierId: e.target.value })}
                  className="w-full h-9 px-2 text-xs border border-border rounded-xl bg-white"
                >
                  <option value="">None / Direct</option>
                  {suppliers.map((s: any) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Paid From</label>
                <select
                  value={expForm.account}
                  onChange={(e) => setExpForm({ ...expForm, account: e.target.value })}
                  className="w-full h-9 px-2 text-xs border border-border rounded-xl bg-white"
                >
                  <option value="Cashbox">Cashbox (الصندوق)</option>
                  <option value="BankAccount">Bank Account (البنك)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Bill / Receipt Ref</label>
                <input
                  value={expForm.reference}
                  onChange={(e) => setExpForm({ ...expForm, reference: e.target.value })}
                  placeholder="Optional invoice ref"
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Notes</label>
                <input
                  value={expForm.notes}
                  onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExpModal(false)}
                className="px-4 py-2 text-xs font-semibold text-text-secondary border border-border rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingExp}
                className="px-4 py-2 text-xs font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {savingExp ? "Saving..." : "Save Expense"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Supplier Modal */}
      {showSupModal && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateSupplier}
            className="bg-white rounded-2xl border border-border max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Add Supplier / Vendor</h3>
              <button type="button" onClick={() => setShowSupModal(false)} className="p-1 text-text-muted cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Supplier Name *</label>
              <input
                required
                value={supForm.name}
                onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                placeholder="e.g., Al Quoz Luxury Auto Garage"
                className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Category</label>
                <select
                  value={supForm.category}
                  onChange={(e) => setSupForm({ ...supForm, category: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs border border-border rounded-xl bg-white"
                >
                  {SUPPLIER_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">UAE TRN (15 digits)</label>
                <input
                  value={supForm.trn}
                  onChange={(e) => setSupForm({ ...supForm, trn: e.target.value })}
                  placeholder="100..."
                  className="w-full h-9 px-3 text-xs font-mono border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Phone</label>
                <input
                  value={supForm.phone}
                  onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Email</label>
                <input
                  type="email"
                  value={supForm.email}
                  onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                  className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSupModal(false)}
                className="px-4 py-2 text-xs font-semibold text-text-secondary border border-border rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingSup}
                className="px-4 py-2 text-xs font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {savingSup ? "Saving..." : "Save Supplier"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
