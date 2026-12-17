"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Plus,
  Receipt,
  Printer,
  Send,
  Zap,
  Copy,
  Check,
  ExternalLink,
  Trash2,
} from "lucide-react";

const STATUS_BADGES: Record<string, string> = {
  Draft: "bg-zinc-100 text-zinc-600",
  Issued: "bg-blue-50 text-blue-700",
  Unpaid: "bg-red-50 text-red-700",
  PartiallyPaid: "bg-blue-50 text-blue-700",
  Paid: "bg-emerald-50 text-emerald-700",
  Overpaid: "bg-purple-50 text-purple-700",
  OnHold: "bg-blue-50 text-blue-700",
  Cancelled: "bg-zinc-100 text-zinc-400 line-through",
  WrittenOff: "bg-zinc-200 text-zinc-600",
};

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [agingFilter, setAgingFilter] = useState("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create Custom Invoice Modal
  const [showCreate, setShowCreate] = useState(false);
  const [clients, setClients] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedContractId, setSelectedContractId] = useState("");
  const [invoiceType, setInvoiceType] = useState<"Rental" | "PostRental">("PostRental");
  const [notes, setNotes] = useState("");
  const [sendNotification, setSendNotification] = useState(true);
  const [lines, setLines] = useState<Array<{ category: string; description: string; quantity: number; unitPrice: number; vatRate: number }>>([
    { category: "AdminFee", description: "Additional Rental Service / Fee", quantity: 1, unitPrice: 100, vatRate: 5 },
  ]);
  const [saving, setSaving] = useState(false);

  const loadInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (typeFilter !== "all") qs.set("type", typeFilter);
      if (agingFilter !== "all") qs.set("aging", agingFilter);

      const res = await fetch(`/api/finance/invoices?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setInvoices(data.invoices || []);
        setSummary(data.summary || null);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter, agingFilter]);

  useEffect(() => {
    void loadInvoices();
  }, [loadInvoices]);

  const openCreateModal = async () => {
    setShowCreate(true);
    if (clients.length === 0) {
      const [cRes, bRes] = await Promise.all([
        fetch("/api/clients?slim=true&skipStats=true"),
        fetch("/api/contracts?limit=50"),
      ]);
      if (cRes.ok) {
        const cd = await cRes.json();
        setClients(cd.clients || []);
      }
      if (bRes.ok) {
        const bd = await bRes.json();
        setContracts(Array.isArray(bd) ? bd : bd.contracts || []);
      }
    }
  };

  const handleCategoryChange = (idx: number, cat: string) => {
    const exempt = ["Deposit", "Salik", "Darb", "Fine", "Parking"].includes(cat);
    setLines((prev) =>
      prev.map((l, i) => (i === idx ? { ...l, category: cat, vatRate: exempt ? 0 : 5 } : l))
    );
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/finance/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: selectedClientId || undefined,
          contractId: selectedContractId || undefined,
          invoiceType,
          notes,
          sendNotification,
          lineItems: lines,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "Failed to create invoice");
        return;
      }
      setShowCreate(false);
      await loadInvoices();
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = async (id: string, url?: string) => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleQuickNotify = async (id: string) => {
    const res = await fetch(`/api/finance/invoices/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send_notification" }),
    });
    if (res.ok) {
      alert("Invoice & Payment Link sent via WhatsApp + Gmail.");
      await loadInvoices();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Tax Invoices (UAE VAT 5%)</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Rental & post-rental Salik/Fine invoices, aging status, MIT auto-charge state, and payment links.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Add Tax Invoice
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase">Total Invoiced</div>
          <div className="text-lg font-bold text-zinc-900 mt-1">{fmtAed(summary?.totalInvoiced)}</div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase">Collected</div>
          <div className="text-lg font-bold text-emerald-700 mt-1">{fmtAed(summary?.totalCollected)}</div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase">Remaining Balance</div>
          <div className="text-lg font-bold text-red-600 mt-1">{fmtAed(summary?.totalRemaining)}</div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase">Total VAT (5%)</div>
          <div className="text-lg font-bold text-zinc-900 mt-1">{fmtAed(summary?.totalVat)}</div>
        </div>
        <div className="bg-white border border-zinc-200 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-zinc-500 uppercase">Overdue / Declined</div>
          <div className="text-lg font-bold text-blue-700 mt-1">
            {summary?.overdueCount || 0} <span className="text-xs font-normal text-zinc-400">({summary?.declinedAutoChargeCount || 0} declined)</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-zinc-200 p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, customer name, plate..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:bg-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 px-3 text-xs font-medium border border-zinc-200 rounded-lg bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="Unpaid">Unpaid</option>
          <option value="PartiallyPaid">Partially Paid</option>
          <option value="Paid">Paid</option>
          <option value="Overpaid">Overpaid</option>
          <option value="OnHold">On Hold</option>
          <option value="Draft">Draft</option>
          <option value="WrittenOff">Written Off</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-9 px-3 text-xs font-medium border border-zinc-200 rounded-lg bg-white"
        >
          <option value="all">All Types</option>
          <option value="Rental">Rental Agreement</option>
          <option value="PostRental">Post-Rental (Tolls & Fines)</option>
          <option value="CreditNote">Credit Note</option>
        </select>
        <select
          value={agingFilter}
          onChange={(e) => setAgingFilter(e.target.value)}
          className="h-9 px-3 text-xs font-medium border border-zinc-200 rounded-lg bg-white"
        >
          <option value="all">All Aging</option>
          <option value="0-30">0-30d Overdue</option>
          <option value="31-60">31-60d Overdue</option>
          <option value="61-90">61-90d Overdue</option>
          <option value="90+">90+d Overdue</option>
        </select>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-xl border border-zinc-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold text-zinc-500 uppercase">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Customer & Vehicle</th>
                <th className="py-3 px-4">Subtotal & VAT</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Remaining Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-sm">
              {invoices.map((inv: any) => (
                <tr key={inv._id} className="hover:bg-zinc-50/70">
                  <td className="py-3 px-4">
                    <Link href={`/finance/invoices/${inv._id}`} className="font-bold text-zinc-900 hover:text-red-600 flex items-center gap-1.5">
                      <Receipt className="w-3.5 h-3.5 text-zinc-400" />
                      {inv.invoiceNumber}
                    </Link>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      {inv.invoiceType} • {new Date(inv.issuedAt).toLocaleDateString("en-GB")}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-zinc-900">{inv.customerName}</div>
                    <div className="text-xs text-zinc-500">{inv.vehicleLabel || "—"}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-zinc-600">
                    <div>Excl. VAT: {fmtAed(inv.subtotalExclVat)}</div>
                    <div className="text-zinc-500">VAT 5%: {fmtAed(inv.vatTotal)}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-zinc-900">{fmtAed(inv.totalAmount)}</td>
                  <td className="py-3 px-4 text-right font-bold text-zinc-900">
                    <span className={Number(inv.remainingAmount) > 0 ? "text-red-600" : "text-emerald-700"}>
                      {fmtAed(inv.remainingAmount)}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${STATUS_BADGES[inv.status] || "bg-zinc-100 text-zinc-700"}`}>
                      {inv.status}
                    </span>
                    {inv.autoChargeStatus && inv.autoChargeStatus !== "None" && (
                      <div className={`text-[10px] font-semibold mt-1 ${inv.autoChargeStatus === "Declined" ? "text-red-600" : inv.autoChargeStatus === "Approved" ? "text-emerald-600" : "text-blue-600"}`}>
                        Card: {inv.autoChargeStatus}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link
                        href={`/finance/invoices/${inv._id}`}
                        title="Manage & Charge"
                        className="p-1.5 rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                      >
                        <Zap className="w-3.5 h-3.5 text-blue-600" />
                      </Link>
                      <Link
                        href={`/finance/invoices/${inv._id}/print`}
                        target="_blank"
                        title="Print Tax Invoice PDF"
                        className="p-1.5 rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        onClick={() => handleQuickNotify(inv._id)}
                        title="Send WhatsApp & Gmail"
                        className="p-1.5 rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                      >
                        <Send className="w-3.5 h-3.5 text-blue-600" />
                      </button>
                      {inv.paymentLinkUrl && Number(inv.remainingAmount) > 0 && (
                        <>
                          <button
                            onClick={() => handleCopy(inv._id, inv.paymentLinkUrl)}
                            title="Copy Payment Link"
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                          >
                            {copiedId === inv._id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <a
                            href={inv.paymentLinkUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Open Payment Page"
                            className="p-1.5 rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && invoices.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs text-zinc-400">
                    No invoices match this filter. Invoices are generated automatically on contract creation or when billing tolls & fines.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Invoice Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateInvoice}
            className="bg-white rounded-2xl border border-zinc-200 max-w-2xl w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-lg font-bold text-zinc-900">Create UAE Tax Invoice</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Type</label>
                <select
                  value={invoiceType}
                  onChange={(e) => setInvoiceType(e.target.value as any)}
                  className="w-full h-9 px-2.5 text-sm border border-zinc-200 rounded-lg"
                >
                  <option value="PostRental">Post-Rental (Tolls/Fines/Extra)</option>
                  <option value="Rental">Rental Service</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Customer</label>
                <select
                  required
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm border border-zinc-200 rounded-lg"
                >
                  <option value="">Select client...</option>
                  {clients.map((c: any) => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-600 mb-1">Contract (Optional)</label>
                <select
                  value={selectedContractId}
                  onChange={(e) => setSelectedContractId(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm border border-zinc-200 rounded-lg"
                >
                  <option value="">Standalone invoice</option>
                  {contracts.map((b: any) => (
                    <option key={b._id} value={b._id}>
                      #{b.contractNumber || b._id.slice(-6)} — {b.clientId?.name || "Client"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-zinc-700 uppercase">Invoice Lines (Govt Tolls/Fines auto 0% VAT)</span>
                <button
                  type="button"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      { category: "Salik", description: "Salik Toll Crossing", quantity: 1, unitPrice: 4, vatRate: 0 },
                    ])
                  }
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  + Add Line
                </button>
              </div>
              {lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={line.category}
                    onChange={(e) => handleCategoryChange(idx, e.target.value)}
                    className="col-span-3 h-9 px-2 text-xs border border-zinc-200 rounded-lg"
                  >
                    <option value="Rental">Rental (5%)</option>
                    <option value="AdminFee">Admin Fee (5%)</option>
                    <option value="ExtraKm">Extra KM (5%)</option>
                    <option value="Fuel">Fuel (5%)</option>
                    <option value="Damage">Damage (5%)</option>
                    <option value="Salik">Salik (0%)</option>
                    <option value="Darb">Darb (0%)</option>
                    <option value="Fine">Traffic Fine (0%)</option>
                    <option value="Parking">Parking (0%)</option>
                  </select>
                  <input
                    required
                    value={line.description}
                    onChange={(e) =>
                      setLines((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))
                    }
                    className="col-span-4 h-9 px-2.5 text-xs border border-zinc-200 rounded-lg"
                    placeholder="Description"
                  />
                  <input
                    type="number"
                    min="1"
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((p) => p.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)))
                    }
                    className="col-span-1 h-9 px-1.5 text-xs border border-zinc-200 rounded-lg text-center"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((p) => p.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) } : x)))
                    }
                    className="col-span-2 h-9 px-2 text-xs border border-zinc-200 rounded-lg text-right"
                  />
                  <span className="col-span-1 text-center text-[11px] font-bold text-zinc-500">{line.vatRate}%</span>
                  <button
                    type="button"
                    onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                    disabled={lines.length <= 1}
                    className="col-span-1 flex justify-center text-zinc-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-600 mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional reference or plate notes"
                className="w-full h-9 px-3 text-sm border border-zinc-200 rounded-lg"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sendNotification}
                onChange={(e) => setSendNotification(e.target.checked)}
                className="rounded border-zinc-300"
              />
              Send Tax Invoice + Payment Link via WhatsApp & Gmail immediately
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="h-9 px-4 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-9 px-4 text-xs font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {saving ? "Issuing..." : "Issue Tax Invoice"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
