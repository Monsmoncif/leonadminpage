"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  ShieldAlert,
  CheckCircle2,
  Plus,
  Search,
  X,
  Trash2,
  RotateCcw,
  DollarSign,
  ExternalLink,
  ChevronDown,
  Check,
} from "lucide-react";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import { useToast } from "@/components/providers/ToastProvider";

const REASONS = [
  "Unpaid Balance",
  "Traffic Fines / Tolls",
  "Vehicle Damage",
  "Late Return / Theft Risk",
  "Fraud / Invalid Docs",
  "Other",
];

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function BlacklistPageContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const [entries, setEntries] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("Active");
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Add modal
  const [showAdd, setShowAdd] = useState(false);
  const [clients, setClients] = useState<any[]>([]);
  const [clientsLoading, setClientsLoading] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const clientPickerRef = useRef<HTMLDivElement | null>(null);
  const clientInputRef = useRef<HTMLInputElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    clientId: "",
    reason: "Unpaid Balance",
    notes: "",
  });

  const selectedClient = useMemo(
    () => clients.find((c: any) => String(c._id) === String(form.clientId)) || null,
    [clients, form.clientId]
  );

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q || (selectedClient && q === String(selectedClient.name || "").trim().toLowerCase())) {
      return clients;
    }
    return clients.filter((c: any) =>
      [c.name, c.phone, c.idNumber, c.passportNumber, c.licenseNumber]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [clients, clientSearch, selectedClient]);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (clientPickerRef.current && !clientPickerRef.current.contains(e.target as Node)) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== "all") qs.set("status", statusFilter);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/blacklist?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setEntries(data.entries || []);
        setStats(data.stats || null);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const openAddModal = useCallback(async (preselectClientId?: string) => {
    setShowAdd(true);
    setClientSearch("");
    setClientDropdownOpen(false);
    let list = clients;
    if (list.length === 0) {
      setClientsLoading(true);
      try {
        const res = await fetch("/api/clients?slim=true&skipStats=true");
        if (res.ok) {
          const d = await res.json();
          list = d.clients || [];
          setClients(list);
        }
      } finally {
        setClientsLoading(false);
      }
    }
    if (preselectClientId) {
      const found = list.find((c: any) => String(c._id) === String(preselectClientId));
      if (found) {
        setForm((prev) => ({
          ...prev,
          clientId: String(found._id),
        }));
        setClientSearch(found.name || "");
      }
    }
  }, [clients]);

  useEffect(() => {
    const cid = searchParams.get("clientId");
    if (cid) {
      void openAddModal(cid);
    }
  }, [searchParams, openAddModal]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.clientId) {
      toast.error("Please select a client first");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/blacklist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: form.clientId,
          reason: form.reason,
          notes: form.notes.trim(),
          severity: "HardBlock",
          amountOwed: 0,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Failed to add to blacklist");
        return;
      }
      const clientName = selectedClient?.name || json.entry?.fullName || "Client";
      toast.success(`${clientName} added to Blacklist.`);
      setShowAdd(false);
      setClientSearch("");
      setForm({
        clientId: "",
        reason: "Unpaid Balance",
        notes: "",
      });
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (entry: any) => {
    const nextStatus = entry.status === "Active" ? "Resolved" : "Active";
    const res = await fetch(`/api/blacklist/${entry._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast.success(
        nextStatus === "Resolved"
          ? "Blacklist entry resolved & customer unblocked."
          : "Customer re-added to active blacklist."
      );
      await load();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/blacklist/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Blacklist record removed.");
      await load();
    }
  };

  const totalPages = Math.max(1, Math.ceil(entries.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = entries.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 animate-fade-in-up">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Customer Blacklist</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Block high-risk renters by Name, Emirates ID, Passport, License, or Phone — checked automatically before every contract.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openAddModal()}
          className="inline-flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark text-white px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm cursor-pointer"
        >
          <Plus size={17} />
          <span>Add to Blacklist</span>
        </button>
      </div>

      {/* StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
        <StatCard
          icon={Ban}
          label="Active Blacklisted"
          value={stats?.activeCount || 0}
          accentColor="#E53935"
          active={statusFilter === "Active"}
          onClick={() => {
            setStatusFilter((p) => (p === "Active" ? "all" : "Active"));
            setCurrentPage(1);
          }}
        />
        <StatCard
          icon={ShieldAlert}
          label="Hard Rental Blocks"
          value={stats?.hardBlockCount || 0}
          accentColor="#DC2626"
        />
        <StatCard
          icon={DollarSign}
          label="Active Owed Amount"
          value={fmtAed(stats?.totalOwed)}
          accentColor="#2563EB"
        />
        <StatCard
          icon={CheckCircle2}
          label="Resolved Cases"
          value={stats?.resolvedCount || 0}
          accentColor="#22C55E"
          active={statusFilter === "Resolved"}
          onClick={() => {
            setStatusFilter((p) => (p === "Resolved" ? "all" : "Resolved"));
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Toolbar */}
      <div className="bg-card rounded-2xl border border-border p-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-md w-full">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search name, phone, Emirates ID, passport, license..."
            className="w-full text-xs sm:text-sm border border-border rounded-xl pl-10 pr-8 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {["Active", "Resolved", "all"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                statusFilter === st
                  ? "bg-brand text-white border-brand"
                  : "bg-white text-text-secondary border-border hover:bg-gray-50"
              }`}
            >
              {st === "all" ? "All" : st}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border bg-gray-50/75 text-[11px] text-text-muted font-semibold uppercase tracking-wider">
                <th className="text-left py-2.5 px-4">Customer &amp; Contact</th>
                <th className="text-left py-2.5 px-4">ID / Passport / License</th>
                <th className="text-left py-2.5 px-4">Reason &amp; Severity</th>
                <th className="text-right py-2.5 px-4">Amount Owed</th>
                <th className="text-left py-2.5 px-4">Status</th>
                <th className="text-right py-2.5 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {loading && entries.length === 0 ? (
                [1, 2, 3].map((i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="py-4 px-4">
                      <div className="h-8 bg-gray-100 rounded-lg" />
                    </td>
                  </tr>
                ))
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <Ban size={32} className="text-gray-300 mx-auto mb-2" />
                    <p className="text-sm font-bold text-text-primary">No blacklist records found</p>
                    <p className="text-xs text-text-muted mt-0.5">
                      Add any customer with unpaid balances, severe damage, or invalid documents to prevent future rentals.
                    </p>
                  </td>
                </tr>
              ) : (
                paginated.map((e: any) => (
                  <tr key={e._id} className="bg-white hover:bg-gray-50/75 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-text-primary flex items-center gap-1.5">
                        <span>{e.fullName}</span>
                        {e.clientId?._id && (
                          <Link
                            href={`/clients/${e.clientId._id}`}
                            className="text-blue-600 hover:underline inline-flex items-center"
                            title="Open client profile"
                          >
                            <ExternalLink size={12} />
                          </Link>
                        )}
                      </div>
                      <p className="text-[11px] text-text-muted mt-0.5">{e.phone || "No phone"}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-text-secondary space-y-0.5">
                      {e.idNumber && <div>ID: {e.idNumber}</div>}
                      {e.passportNumber && <div>Passport: {e.passportNumber}</div>}
                      {e.licenseNumber && <div>License: {e.licenseNumber}</div>}
                      {!e.idNumber && !e.passportNumber && !e.licenseNumber && <span className="text-text-muted">—</span>}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-text-primary">{e.reason}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            e.severity === "HardBlock"
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : "bg-blue-50 text-blue-700 border border-blue-200"
                          }`}
                        >
                          {e.severity === "HardBlock" ? "Hard Block" : "Warning"}
                        </span>
                      </div>
                      {e.notes && <p className="text-[11px] text-text-muted mt-0.5 max-w-xs truncate">{e.notes}</p>}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {Number(e.amountOwed || 0) > 0 ? (
                        <div>
                          <span className="font-semibold text-red-600">{fmtAed(e.amountOwed)}</span>
                          {(Number(e.autoOwedInvoices || 0) > 0 || Number(e.autoOwedTolls || 0) > 0) && (
                            <div className="text-[10px] text-text-muted mt-0.5">
                              {[
                                Number(e.autoOwedInvoices || 0) > 0 ? `Inv ${fmtAed(e.autoOwedInvoices)}` : "",
                                Number(e.autoOwedTolls || 0) > 0 ? `Fines ${fmtAed(e.autoOwedTolls)}` : "",
                              ]
                                .filter(Boolean)
                                .join(" • ")}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-text-muted font-medium">—</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                          e.status === "Active"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {e.status}
                      </span>
                      <div className="text-[10px] text-text-muted mt-0.5">
                        By {e.addedBy || "Admin"} • {new Date(e.createdAt).toLocaleDateString("en-GB")}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(e)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer inline-flex items-center gap-1 ${
                            e.status === "Active"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                              : "bg-red-50 text-red-700 border-red-200 hover:bg-red-100"
                          }`}
                        >
                          {e.status === "Active" ? (
                            <>
                              <CheckCircle2 size={12} /> Resolve
                            </>
                          ) : (
                            <>
                              <RotateCcw size={12} /> Re-Block
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(e._id)}
                          className="p-1.5 text-text-muted hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                          title="Delete record"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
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
          totalItems={entries.length}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(limit) => {
            setItemsPerPage(limit);
            setCurrentPage(1);
          }}
        />
      </div>

      {/* Add Blacklist Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAdd}
            className="bg-white rounded-2xl border border-border max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                <Ban size={18} className="text-red-600" /> Add Customer to Blacklist
              </h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1 text-text-muted hover:text-text-primary rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div ref={clientPickerRef} className="relative">
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Select Client *
              </label>
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
                />
                <input
                  ref={clientInputRef}
                  type="text"
                  value={clientSearch}
                  onFocus={() => setClientDropdownOpen(true)}
                  onChange={(e) => {
                    const val = e.target.value;
                    setClientSearch(val);
                    setClientDropdownOpen(true);
                    if (form.clientId && selectedClient && val !== selectedClient.name) {
                      setForm((prev) => ({ ...prev, clientId: "" }));
                    }
                  }}
                  placeholder={clientsLoading ? "Loading clients..." : "Type client name, phone, or ID to select..."}
                  className="w-full h-10 pl-9 pr-14 text-xs sm:text-sm border border-border rounded-xl bg-white focus:outline-none focus:border-blue-500"
                />
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {(clientSearch || form.clientId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setClientSearch("");
                        setForm((prev) => ({ ...prev, clientId: "" }));
                        setClientDropdownOpen(true);
                        clientInputRef.current?.focus();
                      }}
                      className="p-1 text-text-muted hover:text-text-primary rounded-md cursor-pointer"
                      title="Clear selection"
                    >
                      <X size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setClientDropdownOpen((v) => !v)}
                    className="p-1 text-text-muted hover:text-text-primary rounded-md cursor-pointer"
                    title="Show clients list"
                  >
                    <ChevronDown size={15} className={`transition-transform ${clientDropdownOpen ? "rotate-180" : ""}`} />
                  </button>
                </div>
              </div>

              {clientDropdownOpen && (
                <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 bg-white border border-border rounded-xl shadow-xl max-h-52 overflow-y-auto divide-y divide-border/40">
                  {clientsLoading ? (
                    <div className="px-3 py-3 text-xs text-text-muted text-center">Loading clients...</div>
                  ) : filteredClients.length === 0 ? (
                    <div className="px-3 py-3 text-xs text-text-muted text-center">
                      No clients matching &ldquo;{clientSearch}&rdquo;
                    </div>
                  ) : (
                    filteredClients.slice(0, 80).map((c: any) => {
                      const isSelected = String(c._id) === String(form.clientId);
                      const sub = [
                        c.phone && c.phone !== "N/A" ? c.phone : "",
                        c.idNumber && c.idNumber !== "N/A" ? `ID: ${c.idNumber}` : "",
                        c.passportNumber ? `Passport: ${c.passportNumber}` : "",
                      ]
                        .filter(Boolean)
                        .join(" • ");
                      return (
                        <button
                          key={c._id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setForm((prev) => ({ ...prev, clientId: String(c._id) }));
                            setClientSearch(c.name || "");
                            setClientDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected ? "bg-red-50/70" : "hover:bg-blue-50/60"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold text-text-primary truncate flex items-center gap-1.5">
                              <span>{c.name}</span>
                              {c.status === "Blacklisted" && (
                                <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold">
                                  Blacklisted
                                </span>
                              )}
                            </div>
                            {sub && <div className="text-[11px] text-text-muted truncate">{sub}</div>}
                          </div>
                          {isSelected && <Check size={14} className="text-red-600 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              )}

              {selectedClient && (
                <div className="mt-2 px-3 py-2 rounded-xl bg-red-50/70 border border-red-200 text-xs text-text-secondary flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold text-red-700">{selectedClient.name}</span>
                  {selectedClient.phone && selectedClient.phone !== "N/A" && (
                    <span>Phone: {selectedClient.phone}</span>
                  )}
                  {selectedClient.idNumber && selectedClient.idNumber !== "N/A" && (
                    <span>ID: {selectedClient.idNumber}</span>
                  )}
                  {selectedClient.passportNumber && (
                    <span>Passport: {selectedClient.passportNumber}</span>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Reason Category *
              </label>
              <select
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                className="w-full h-10 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white focus:outline-none focus:border-blue-500"
              >
                {REASONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                Why is this client blacklisted? (Optional)
              </label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional note explaining why this client is blacklisted..."
                className="w-full p-3 text-xs sm:text-sm border border-border rounded-xl bg-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-4 py-2 text-xs font-semibold text-text-secondary border border-border rounded-xl hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving..." : "Confirm Blacklist"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function BlacklistPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-text-muted">Loading blacklist...</div>}>
      <BlacklistPageContent />
    </Suspense>
  );
}
