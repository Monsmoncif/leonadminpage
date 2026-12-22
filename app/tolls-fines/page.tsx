"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  Upload,
  RefreshCw,
  Plus,
  Search,
  Receipt,
  CheckSquare,
  Square,
  FileSpreadsheet,
  Filter,
  ChevronDown,
  X,
  Trash2,
  Sparkles,
  ExternalLink,
  Loader2,
} from "lucide-react";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import { useToast } from "@/components/providers/ToastProvider";
import {
  RtaLogoIcon,
  SalikLogoIcon,
  DarbLogoIcon,
  DubaiPoliceLogoIcon,
} from "@/components/icons/UaeAuthorityIcons";

const FILTER_OPTIONS = [
  { id: "all", label: "All Records", dot: "bg-gray-400" },
  { id: "Fine", label: "Traffic Fines", dot: "bg-red-500" },
  { id: "Toll", label: "Tolls (Salik & Darb)", dot: "bg-blue-500" },
  { id: "Parking", label: "Parking", dot: "bg-sky-500" },
  { id: "new_post_return", label: "Post-Return NEW", dot: "bg-red-600" },
  { id: "unmatched", label: "Unmatched", dot: "bg-blue-600" },
];

const STATUS_BADGE: Record<string, string> = {
  Paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Invoiced: "bg-blue-50 text-blue-700 border-blue-200",
  PendingReview: "bg-sky-50 text-sky-700 border-sky-200",
  Unmatched: "bg-red-50 text-red-700 border-red-200",
  Disputed: "bg-red-50 text-red-700 border-red-200",
  CompanyExpense: "bg-gray-100 text-gray-600 border-gray-200",
};

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function TollsAndFinesPage() {
  const toast = useToast();
  const [tab, setTab] = useState("all");
  const [authorityFilter, setAuthorityFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [cards, setCards] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [billingBusy, setBillingBusy] = useState(false);

  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterDropdownRef = useRef<HTMLDivElement>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Modals
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [importMode, setImportMode] = useState<"file" | "paste">("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [authorityHint, setAuthorityHint] = useState<string>("auto");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [csvText, setCsvText] = useState(
    "Authority,Category,Reference,Plate,Date,Time,Location,Description,Amount,KnowledgeFee\nRTA,Fine,RTA-774810,X 51341,2026-12-01,14:25,Sheikh Zayed Rd,Exceeding speed limit by 20 km/h,300,20\nSalik,Toll,SLK-99302,X 51341,2026-12-01,15:10,Al Barsha Gate,Salik Gate Crossing,4,0"
  );
  const [importing, setImporting] = useState(false);

  const [showManualModal, setShowManualModal] = useState(false);
  const [submittingManual, setSubmittingManual] = useState(false);
  const [manual, setManual] = useState({
    authority: "RTA",
    category: "Fine",
    externalRef: "",
    plateNumber: "",
    occurredAt: new Date().toISOString().slice(0, 16),
    locationOrGate: "",
    offenceTitle: "",
    baseAmount: "",
    knowledgeFee: "20",
  });

  const [syncResult, setSyncResult] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
        setIsFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (["Fine", "Toll", "Parking"].includes(tab)) qs.set("category", tab);
      if (tab === "new_post_return") qs.set("newOnly", "true");
      if (tab === "unmatched") qs.set("status", "Unmatched");
      if (authorityFilter !== "all") qs.set("authority", authorityFilter);
      if (search.trim()) qs.set("search", search.trim());

      const res = await fetch(`/api/tolls-fines?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setCards(data.authorityCards || null);
      }
    } finally {
      setLoading(false);
    }
  }, [tab, authorityFilter, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBillSelected = async () => {
    if (selectedIds.length === 0) return;
    setBillingBusy(true);
    try {
      const res = await fetch("/api/tolls-fines/bill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tollAndFineIds: selectedIds, sendNotification: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Could not create post-rental invoice(s).");
        return;
      }
      toast.success(`Created ${json.count} Tax Invoice(s) and notified client via WhatsApp & Gmail.`);
      setSelectedIds([]);
      await load();
    } finally {
      setBillingBusy(false);
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (importMode === "file" && !selectedFile) {
      toast.error("Please choose an Excel (.xlsx, .xls) or CSV file first.");
      return;
    }
    if (importMode === "paste" && !csvText.trim()) {
      toast.error("Please paste CSV rows first.");
      return;
    }

    setImporting(true);
    try {
      let res: Response;
      if (importMode === "file" && selectedFile) {
        const fd = new FormData();
        fd.append("file", selectedFile);
        fd.append("authorityHint", authorityHint);
        res = await fetch("/api/tolls-fines/import", {
          method: "POST",
          body: fd,
        });
      } else {
        res = await fetch("/api/tolls-fines/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csvText, authorityHint }),
        });
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Import failed");
        return;
      }
      const portalTag = json.detectedPortal ? ` [${json.detectedPortal}]` : "";
      toast.success(
        `Imported ${json.inserted} record(s)${portalTag} (${json.matchedCount} matched to contracts, ${json.skippedDuplicates} duplicates skipped).`
      );
      setShowCsvModal(false);
      setSelectedFile(null);
      setAuthorityHint("auto");
      await load();
    } finally {
      setImporting(false);
    }
  };

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingManual(true);
    try {
      const res = await fetch("/api/tolls-fines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...manual,
          baseAmount: Number(manual.baseAmount || 0),
          knowledgeFee: Number(manual.knowledgeFee || 0),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Failed to add record");
        return;
      }
      toast.success("Toll / Fine recorded and matched.");
      setShowManualModal(false);
      setManual({
        authority: "RTA",
        category: "Fine",
        externalRef: "",
        plateNumber: "",
        occurredAt: new Date().toISOString().slice(0, 16),
        locationOrGate: "",
        offenceTitle: "",
        baseAmount: "",
        knowledgeFee: "20",
      });
      await load();
    } finally {
      setSubmittingManual(false);
    }
  };

  const handleSync = async (demoMode = false) => {
    setSyncing(true);
    try {
      const res = await fetch("/api/tolls-fines/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(demoMode ? { mode: "demo_sample" } : {}),
      });
      const json = await res.json().catch(() => ({}));
      setSyncResult(json);
      if (json.ingestResult?.inserted > 0) {
        toast.success(`Synced ${json.ingestResult.inserted} new transaction(s).`);
      } else {
        toast.success("Sync completed.");
      }
      await load();
    } finally {
      setSyncing(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const res = await fetch(`/api/tolls-fines/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerBillingStatus: status, isPostReturnNew: false }),
    });
    if (res.ok) {
      toast.success(`Status updated to ${status}`);
      await load();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/tolls-fines/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Record deleted.");
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      await load();
    }
  };

  const totalPages = Math.max(1, Math.ceil(items.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = items.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);
  const currentFilterLabel =
    FILTER_OPTIONS.find((f) => f.id === tab)?.label || "All Records";

  const sparklines = {
    rta: [12, 18, 15, 22, 19, 25, 21],
    salik: [40, 44, 38, 52, 48, 55, 50],
    darb: [10, 12, 9, 14, 15, 13, 16],
    police: [5, 8, 6, 9, 7, 11, 8],
  };

  return (
    <div className="space-y-6">
      {/* ===== Summary Header (Matches Bookings & Units Pages) ===== */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 animate-fade-in-up">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Tolls &amp; Fines</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Track RTA, Salik, Darb, and Dubai Police records with automatic contract matching and billing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => handleSync(false)}
            disabled={syncing}
            className="flex items-center justify-center gap-1.5 bg-white hover:bg-gray-50 text-text-secondary border border-border px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={15} className={syncing ? "animate-spin text-brand" : "text-text-muted"} />
            <span>Sync APIs</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setImportMode("file");
              setShowCsvModal(true);
            }}
            className="flex items-center justify-center gap-1.5 bg-white hover:bg-gray-50 text-text-secondary border border-border px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-xs transition-all cursor-pointer"
          >
            <FileSpreadsheet size={15} className="text-emerald-600" />
            <span>Import Excel / CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualModal(true)}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark text-white px-4 sm:px-5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm shadow-sm hover:shadow transition-all cursor-pointer"
          >
            <Plus size={17} />
            <span>Add Fine / Toll</span>
          </button>
        </div>
      </div>

      {/* ===== Primary Authority StatCards (Matches Bookings & Units 4-Card Row) ===== */}
      {loading && !cards ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-card border border-border rounded-2xl h-[130px] p-5 animate-pulse">
              <div className="flex justify-between">
                <div className="w-11 h-11 bg-gray-200 rounded-xl mb-3" />
                <div className="w-16 h-8 bg-gray-100 rounded-md" />
              </div>
              <div className="w-24 h-4 bg-gray-200 rounded-md mb-2" />
              <div className="w-20 h-7 bg-gray-200 rounded-md" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
          <div className="stagger-1">
            <StatCard
              icon={RtaLogoIcon}
              label={`RTA Fines (${cards?.rta?.count || 0})`}
              value={fmtAed(cards?.rta?.amount)}
              accentColor="#E53935"
              sparkData={sparklines.rta}
              active={authorityFilter === "RTA"}
              onClick={() => {
                setAuthorityFilter((p) => (p === "RTA" ? "all" : "RTA"));
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="stagger-2">
            <StatCard
              icon={SalikLogoIcon}
              label={`Salik Tolls (${cards?.salik?.count || 0})`}
              value={fmtAed(cards?.salik?.amount)}
              accentColor="#2563EB"
              sparkData={sparklines.salik}
              active={authorityFilter === "Salik"}
              onClick={() => {
                setAuthorityFilter((p) => (p === "Salik" ? "all" : "Salik"));
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="stagger-3">
            <StatCard
              icon={DarbLogoIcon}
              label={`Darb Tolls (${cards?.darb?.count || 0})`}
              value={fmtAed(cards?.darb?.amount)}
              accentColor="#0EA5E9"
              sparkData={sparklines.darb}
              active={authorityFilter === "Darb"}
              onClick={() => {
                setAuthorityFilter((p) => (p === "Darb" ? "all" : "Darb"));
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="stagger-4">
            <StatCard
              icon={DubaiPoliceLogoIcon}
              label={`Dubai Police (${cards?.dubaiPolice?.count || 0})`}
              value={fmtAed(cards?.dubaiPolice?.amount)}
              accentColor="#22C55E"
              sparkData={sparklines.police}
              active={authorityFilter === "Dubai Police"}
              onClick={() => {
                setAuthorityFilter((p) => (p === "Dubai Police" ? "all" : "Dubai Police"));
                setCurrentPage(1);
              }}
            />
          </div>
        </div>
      )}

      {/* Sync Result Banner */}
      {syncResult && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="font-bold">Sync Summary:</span> Inserted{" "}
            <strong>{syncResult.ingestResult?.inserted || 0}</strong> • Matched{" "}
            <strong>{syncResult.ingestResult?.matchedCount || 0}</strong> •{" "}
            {(syncResult.portalReports || [])
              .map((r: any) => `${r.portal}: ${r.status}`)
              .join(" | ")}
          </div>
          <button
            type="button"
            onClick={() => setSyncResult(null)}
            className="text-blue-700 hover:text-blue-950 font-semibold shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ===== Main Content Area (Matches Bookings & Clients Table Layout) ===== */}
      <div className="flex flex-col gap-5 animate-fade-in-up stagger-2">
        {/* Toolbar */}
        <div className="relative z-20 bg-card rounded-xl sm:rounded-2xl border border-border p-3 sm:p-4 shadow-xs sm:shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative max-w-sm w-full">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
            />
            <input
              type="text"
              placeholder="Search by plate, ticket ref, location..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full text-xs sm:text-sm border border-border rounded-xl pl-10 pr-8 py-2 bg-white text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all shadow-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary p-0.5 rounded cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Right Controls: Bulk Bill + Filter Dropdown */}
          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={billingBusy}
                onClick={handleBillSelected}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {billingBusy ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Receipt size={14} />
                )}
                <span>Bill {selectedIds.length} Selected &amp; Notify</span>
              </button>
            )}

            {authorityFilter !== "all" && (
              <button
                type="button"
                onClick={() => {
                  setAuthorityFilter("all");
                  setCurrentPage(1);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-brand/10 text-brand border border-brand/20 hover:bg-brand/15 cursor-pointer"
              >
                <span>Authority: {authorityFilter}</span>
                <X size={13} />
              </button>
            )}

            {/* Category / Status Filter Dropdown (Matches Bookings & Units Dropdown) */}
            <div className="relative" ref={filterDropdownRef}>
              <button
                type="button"
                onClick={() => setIsFilterOpen((o) => !o)}
                className="text-xs sm:text-sm border border-border rounded-xl px-3 py-2 text-text-secondary hover:bg-gray-50 flex items-center gap-2 font-medium transition-colors bg-white whitespace-nowrap shadow-xs cursor-pointer"
              >
                <Filter size={14} className="text-text-muted" />
                <span>{currentFilterLabel}</span>
                {(cards?.postReturnNewCount || 0) > 0 && tab !== "new_post_return" && (
                  <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-bold">
                    {cards.postReturnNewCount}
                  </span>
                )}
                <ChevronDown size={14} className="text-text-muted" />
              </button>
              {isFilterOpen && (
                <div className="absolute top-full mt-2 right-0 w-52 bg-white border border-border rounded-xl shadow-lg z-50 py-1 overflow-hidden">
                  {FILTER_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTab(opt.id);
                        setIsFilterOpen(false);
                        setCurrentPage(1);
                      }}
                      className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm hover:bg-gray-50 transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        tab === opt.id ? "text-brand font-semibold bg-brand/5" : "text-text-secondary"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${opt.dot} shrink-0`} />
                        <span>{opt.label}</span>
                      </span>
                      {opt.id === "new_post_return" && (cards?.postReturnNewCount || 0) > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-bold">
                          {cards.postReturnNewCount}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Table Card */}
        <div className="bg-card rounded-xl sm:rounded-2xl border border-border shadow-xs sm:shadow-sm overflow-hidden card-hover">
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] sm:text-xs md:text-sm">
              <thead>
                <tr className="border-b border-border bg-gray-50/75 text-[9.5px] sm:text-[11px] md:text-xs text-text-muted font-semibold uppercase tracking-wider">
                  <th className="py-2 sm:py-2.5 pl-3 pr-1 w-9" />
                  <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Authority &amp; Ticket</th>
                  <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Plate &amp; Timestamp</th>
                  <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Customer / Contract</th>
                  <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Amount</th>
                  <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Status</th>
                  <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {loading && items.length === 0 ? (
                  [1, 2, 3, 4].map((i) => (
                    <tr key={i} className="animate-pulse">
                      <td colSpan={7} className="py-3.5 px-4">
                        <div className="h-9 bg-gray-100 rounded-lg w-full" />
                      </td>
                    </tr>
                  ))
                ) : paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-5 text-center">
                      <div className="flex flex-col items-center justify-center">
                        <ShieldAlert size={34} className="text-gray-300 mb-3" />
                        <h2 className="text-base sm:text-lg font-bold text-text-primary mb-1">
                          No tolls or fines found
                        </h2>
                        <p className="text-xs sm:text-sm text-text-muted max-w-md">
                          No toll crossings or traffic fines recorded yet.
                        </p>
                        {(search || tab !== "all" || authorityFilter !== "all") && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearch("");
                              setTab("all");
                              setAuthorityFilter("all");
                              setCurrentPage(1);
                            }}
                            className="mt-4 px-3.5 py-2 text-xs sm:text-sm font-semibold text-brand border border-brand/25 rounded-xl hover:bg-brand/5 cursor-pointer"
                          >
                            Clear Filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedItems.map((item: any, idx: number) => {
                    const isSelected = selectedIds.includes(item._id);
                    const canBill =
                      ["PendingReview", "Unmatched"].includes(item.customerBillingStatus) &&
                      Boolean(item.contractId);

                    return (
                      <tr
                        key={item._id}
                        className="bg-white hover:bg-gray-50/75 transition-colors animate-fade-in-up"
                        style={{ animationDelay: `${idx * 0.03 + 0.04}s` }}
                      >
                        <td className="py-2 sm:py-2.5 pl-3 pr-1">
                          {canBill ? (
                            <button
                              type="button"
                              onClick={() => toggleSelect(item._id)}
                              className="text-text-muted hover:text-brand cursor-pointer"
                              title="Select for invoicing"
                            >
                              {isSelected ? (
                                <CheckSquare size={16} className="text-brand" />
                              ) : (
                                <Square size={16} />
                              )}
                            </button>
                          ) : null}
                        </td>

                        {/* Authority & Ticket */}
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm leading-tight">
                              {item.authority}
                            </span>
                            {item.isPostReturnNew && item.customerBillingStatus === "PendingReview" && (
                              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold">
                                NEW POST-RETURN
                              </span>
                            )}
                          </div>
                          <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 leading-tight truncate max-w-[240px]">
                            {item.externalRef}
                            {item.offenceTitle ? ` • ${item.offenceTitle}` : ""}
                            {item.locationOrGate ? ` (${item.locationOrGate})` : ""}
                          </p>
                        </td>

                        {/* Plate & Timestamp */}
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                          <p className="font-medium text-text-secondary text-[11px] sm:text-xs md:text-sm leading-tight">
                            {item.plateNumber}
                          </p>
                          <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 leading-tight">
                            {new Date(item.occurredAt).toLocaleString("en-GB")}
                          </p>
                        </td>

                        {/* Matched Customer / Contract */}
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4">
                          {item.contractId ? (
                            <>
                              <p className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm leading-tight">
                                {item.clientId?.name || "Matched Client"}
                              </p>
                              <Link
                                href={`/bookings/${item.contractId._id}/tolls`}
                                className="inline-flex items-center gap-1 text-[9.5px] sm:text-[11px] text-blue-600 hover:underline mt-0.5"
                              >
                                Contract #{item.contractId.contractNumber || String(item.contractId._id).slice(-6)}
                                <ExternalLink size={10} />
                              </Link>
                            </>
                          ) : (
                            <p className="text-[11px] sm:text-xs font-medium text-red-600">
                              Unmatched plate / period
                            </p>
                          )}
                        </td>

                        {/* Amount */}
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 text-right whitespace-nowrap">
                          <p className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm leading-tight">
                            {fmtAed(item.totalBilledAmount)}
                          </p>
                          <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 leading-tight">
                            Base {item.baseAmount}
                            {item.knowledgeFee ? ` + KF ${item.knowledgeFee}` : ""}
                            {item.adminFee ? ` + Fee ${item.adminFee}` : ""}
                          </p>
                        </td>

                        {/* Status */}
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] sm:text-[11px] font-semibold ${
                              STATUS_BADGE[item.customerBillingStatus] ||
                              "bg-gray-100 text-gray-700 border-gray-200"
                            }`}
                          >
                            {item.customerBillingStatus}
                          </span>
                          {item.invoiceId && (
                            <div className="mt-0.5">
                              <Link
                                href={`/finance/invoices/${item.invoiceId._id}`}
                                className="text-[10px] font-semibold text-brand hover:underline"
                              >
                                {item.invoiceId.invoiceNumber}
                              </Link>
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            {item.customerBillingStatus !== "CompanyExpense" &&
                              item.customerBillingStatus !== "Paid" && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(item._id, "CompanyExpense")}
                                  className="px-2 py-1 text-[10px] sm:text-[11px] font-semibold text-text-secondary border border-border rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
                                  title="Mark as company expense"
                                >
                                  Company Cost
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() => handleDelete(item._id)}
                              className="p-1.5 text-text-muted hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete record"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={items.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(limit) => {
              setItemsPerPage(limit);
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      {/* ===== Excel / CSV Import Modal ===== */}
      {showCsvModal && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <form
            onSubmit={handleCsvImport}
            className="bg-white rounded-2xl sm:rounded-3xl border border-border max-w-2xl w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
                <FileSpreadsheet size={19} className="text-emerald-600" />
                Import UAE Portal Excel / CSV
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowCsvModal(false);
                  setSelectedFile(null);
                }}
                className="p-1 text-text-muted hover:text-text-primary rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-text-secondary leading-relaxed">
              Upload official <strong>Excel (.xlsx / .xls)</strong> or <strong>CSV</strong> exports straight from{" "}
              <strong>Salik Business Portal</strong>, <strong>Darb Abu Dhabi</strong>, <strong>RTA</strong>, or{" "}
              <strong>Dubai Police / EVG</strong>. Headers, banner rows, plate codes, and timestamps are detected automatically and matched to contracts.
            </p>

            {/* Mode Switcher + Portal Preset */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex p-1 bg-gray-100 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setImportMode("file")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    importMode === "file"
                      ? "bg-white text-text-primary shadow-xs"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  Upload Excel / CSV File
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode("paste")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    importMode === "paste"
                      ? "bg-white text-text-primary shadow-xs"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  Paste CSV Text
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-text-secondary whitespace-nowrap">
                  Portal:
                </label>
                <select
                  value={authorityHint}
                  onChange={(e) => setAuthorityHint(e.target.value)}
                  className="h-9 px-2.5 text-xs font-medium border border-border rounded-xl bg-white text-text-primary focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                >
                  <option value="auto">Auto-Detect (Recommended)</option>
                  <option value="Salik">Salik Business Portal (Dubai)</option>
                  <option value="Darb">Darb Toll Portal (Abu Dhabi)</option>
                  <option value="RTA">RTA Dubai Fines</option>
                  <option value="Dubai Police">Dubai Police / EVG</option>
                  <option value="Parkin">Parkin / Mawaqif Parking</option>
                </select>
              </div>
            </div>

            {importMode === "file" ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const dropped = e.dataTransfer.files?.[0];
                  if (dropped) setSelectedFile(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer ${
                  isDraggingFile
                    ? "border-brand bg-brand/5"
                    : selectedFile
                    ? "border-emerald-300 bg-emerald-50/40"
                    : "border-border bg-gray-50/60 hover:border-brand/50 hover:bg-gray-50"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.txt"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) setSelectedFile(file);
                  }}
                  className="hidden"
                />

                {selectedFile ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                      <FileSpreadsheet size={22} />
                    </div>
                    <p className="text-sm font-bold text-text-primary break-all">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-text-muted">
                      {(selectedFile.size / 1024).toFixed(1)} KB • Ready to parse &amp; match
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="mt-1 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                    >
                      Remove file
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Upload size={20} />
                    </div>
                    <p className="text-sm font-semibold text-text-primary">
                      Drop your Salik, Darb, RTA, or Dubai Police file here
                    </p>
                    <p className="text-xs text-text-muted">
                      or click to browse from your computer
                    </p>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        .XLSX
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                        .XLS
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold">
                        .CSV
                      </span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="w-full p-3 text-xs font-mono border border-border rounded-xl bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
              />
            )}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowCsvModal(false);
                  void handleSync(true);
                }}
                className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Sparkles size={13} /> Run Sandbox Sample Sync instead
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCsvModal(false);
                    setSelectedFile(null);
                  }}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-text-secondary border border-border rounded-xl hover:bg-gray-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importing || (importMode === "file" && !selectedFile)}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
                >
                  {importing ? "Importing..." : "Import & Auto-Match"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===== Add Manual Fine / Toll Modal ===== */}
      {showManualModal && (
        <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <form
            onSubmit={handleManualCreate}
            className="bg-white rounded-2xl sm:rounded-3xl border border-border max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base sm:text-lg font-bold text-text-primary">
                Add UAE Toll / Traffic Fine
              </h3>
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="p-1 text-text-muted hover:text-text-primary rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Authority</label>
                <select
                  value={manual.authority}
                  onChange={(e) => {
                    const auth = e.target.value;
                    setManual({
                      ...manual,
                      authority: auth,
                      category:
                        auth === "Salik" || auth === "Darb"
                          ? "Toll"
                          : auth === "Parkin"
                          ? "Parking"
                          : "Fine",
                      knowledgeFee: auth === "Salik" || auth === "Darb" ? "0" : "20",
                    });
                  }}
                  className="w-full h-9 px-2.5 text-xs sm:text-sm border border-border rounded-xl bg-white"
                >
                  <option value="RTA">RTA</option>
                  <option value="Salik">Salik</option>
                  <option value="Darb">Darb</option>
                  <option value="Dubai Police">Dubai Police</option>
                  <option value="Abu Dhabi Police">Abu Dhabi Police</option>
                  <option value="Sharjah Police">Sharjah Police</option>
                  <option value="Parkin">Parkin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Plate Number</label>
                <input
                  required
                  value={manual.plateNumber}
                  onChange={(e) => setManual({ ...manual, plateNumber: e.target.value })}
                  placeholder="e.g., X 51341"
                  className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Date &amp; Time</label>
                <input
                  required
                  type="datetime-local"
                  value={manual.occurredAt}
                  onChange={(e) => setManual({ ...manual, occurredAt: e.target.value })}
                  className="w-full h-9 px-2.5 text-xs border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Ticket / Trip Ref</label>
                <input
                  value={manual.externalRef}
                  onChange={(e) => setManual({ ...manual, externalRef: e.target.value })}
                  placeholder="Auto if blank"
                  className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">
                Location / Gate &amp; Violation
              </label>
              <input
                value={manual.offenceTitle}
                onChange={(e) => setManual({ ...manual, offenceTitle: e.target.value })}
                placeholder="e.g., Speed Radar / Al Barsha Gate"
                className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Base AED</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={manual.baseAmount}
                  onChange={(e) => setManual({ ...manual, baseAmount: e.target.value })}
                  className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-secondary mb-1">Knowledge Fee AED</label>
                <input
                  type="number"
                  step="0.01"
                  value={manual.knowledgeFee}
                  onChange={(e) => setManual({ ...manual, knowledgeFee: e.target.value })}
                  className="w-full h-9 px-3 text-xs sm:text-sm border border-border rounded-xl bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowManualModal(false)}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-text-secondary border border-border rounded-xl hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingManual}
                className="px-4 py-2 text-xs sm:text-sm font-semibold bg-brand hover:bg-brand-dark text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {submittingManual ? "Saving..." : "Save & Match"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
