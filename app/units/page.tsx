"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search,
  Edit,
  Trash2,
  ChevronDown,
  Loader2,
  AlertCircle,
  Plus,
  CheckCircle,
  Key,
  Wrench,
  Filter,
  Eye,
  Gauge,
  CalendarPlus,
  X,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import CreateUnitModal from "@/components/modals/CreateUnitModal";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import { ExecutiveCarIcon } from "@/components/icons/ExecutiveCarIcon";
import { getClientCache, setClientCache, invalidateClientCache } from "@/lib/client-cache";
import { matchesUnitSearch } from "@/lib/unit-search";

const getValidImages = (unit: any): string[] => {
  const out: string[] = [];
  if (Array.isArray(unit?.images)) {
    for (const img of unit.images) {
      if (typeof img === "string" && img.trim() !== "") out.push(img.trim());
    }
  }
  if (out.length === 0 && typeof unit?.image === "string" && unit.image.trim() !== "") {
    out.push(unit.image.trim());
  }
  return out;
};

const getFirstValidImage = (unit: any): string | null => getValidImages(unit)[0] || null;

function getVidangeMetrics(unit: any) {
  const currentKm = Number(unit?.mileage) || 0;
  const lastVidange =
    unit?.lastOilChangeMileage != null && Number(unit.lastOilChangeMileage) > 0
      ? Number(unit.lastOilChangeMileage)
      : unit?.initialMileage != null && Number(unit.initialMileage) > 0
      ? Number(unit.initialMileage)
      : currentKm;
  const nextVidange = lastVidange + 10000;
  const remaining = nextVidange - currentKm;
  return { currentKm, nextVidange, remaining };
}

function getDocExpiryInfo(dateVal?: string | Date | null) {
  if (!dateVal) return null;
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return null;
  const daysLeft = Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  const formatted = d.toLocaleDateString("en-GB");
  if (daysLeft < 0) {
    return {
      status: "expired" as const,
      label: formatted,
      classes: "text-red-700 bg-red-50 border-red-200 font-bold",
      title: `Expired ${Math.abs(daysLeft)} day(s) ago`,
    };
  }
  if (daysLeft <= 30) {
    return {
      status: "soon" as const,
      label: `${formatted} (${daysLeft}d)`,
      classes: "text-blue-700 bg-blue-50 border-blue-200 font-bold",
      title: `Expires in ${daysLeft} day(s)`,
    };
  }
  return {
    status: "valid" as const,
    label: formatted,
    classes: "text-emerald-700 bg-emerald-50 border-emerald-200 font-medium",
    title: `Valid until ${formatted}`,
  };
}

function UnitThumbnail({ unit }: { unit: any }) {
  const validImages = getValidImages(unit);
  const firstImage = validImages[0] || null;
  const photoCount = validImages.length;
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [firstImage]);

  const showImg = Boolean(firstImage && !hasError);

  return (
    <div className="relative w-24 h-16 sm:w-28 sm:h-[70px] rounded-xl bg-gradient-to-br from-slate-100 via-gray-50 to-gray-100 border border-border/80 flex items-center justify-center shrink-0 overflow-hidden shadow-xs ring-1 ring-black/[0.04] group">
      {showImg && firstImage ? (
        <>
          <img
            src={firstImage}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-35"
          />
          <img
            src={firstImage}
            alt={`${unit.make || ""} ${unit.model || ""}`.trim() || "Vehicle"}
            onError={() => setHasError(true)}
            className="relative z-10 w-full h-full object-contain p-0.5 transition-transform duration-300 group-hover:scale-105"
          />
          {photoCount > 1 && (
            <span className="absolute bottom-1 right-1 z-20 px-1.5 py-0.2 rounded bg-black/60 text-white text-[9px] font-bold leading-tight">
              +{photoCount - 1}
            </span>
          )}
        </>
      ) : (
        <ExecutiveCarIcon size={24} className="text-gray-300" />
      )}
    </div>
  );
}

const getStatusClasses = (status: string) => {
  switch (status) {
    case "Available":
      return "bg-emerald-50 text-emerald-700 border-emerald-300 focus:ring-emerald-300";
    case "Rented":
      return "bg-blue-50 text-blue-700 border-blue-300 focus:ring-blue-300";
    case "Maintenance":
      return "bg-red-50 text-red-700 border-red-300 focus:ring-red-300";
    default:
      return "bg-blue-50 text-blue-700 border-blue-300 focus:ring-blue-300";
  }
};

export default function UnitsPage() {
  const router = useRouter();
  const cachedData =
    typeof window !== "undefined" ? getClientCache<{ units: any[]; stats: any }>("units") : null;
  const [data, setData] = useState<{ units: any[]; stats: any } | null>(cachedData);
  const [loading, setLoading] = useState(!cachedData);
  const [error, setError] = useState<string | null>(null);
  const [isUnitModalOpen, setIsUnitModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const statusDropdownRef = useRef<HTMLDivElement>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const toast = useToast();

  const fetchUnits = async (retryCount = 0, silent = false) => {
    const MAX_RETRIES = 3;
    const shouldShowSpinner = !silent && !data && !getClientCache("units");
    if (shouldShowSpinner) setLoading(true);
    try {
      const res = await fetch("/api/units", { cache: "no-store" });
      if (!res.ok) throw new Error(`Failed to fetch units data (${res.status})`);
      const json = await res.json();
      const formatted = Array.isArray(json) ? { units: json, stats: {} } : json;
      setData(formatted);
      setClientCache("units", formatted);
      setError(null);
    } catch (err: any) {
      console.error(`Units fetch error (attempt ${retryCount + 1}):`, err);
      if (retryCount < MAX_RETRIES) {
        const delay = Math.min(1000 * Math.pow(2, retryCount), 4000);
        await new Promise((res) => setTimeout(res, delay));
        return fetchUnits(retryCount + 1, silent);
      }
      if (!silent && !data) setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const st = new URLSearchParams(window.location.search).get("status");
      if (st && ["All", "Available", "Rented", "Maintenance"].includes(st)) {
        setStatusFilter(st);
      }
    }
    fetchUnits();
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target as Node)) {
        setIsStatusDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleStatusChange = async (unit: any, newStatus: string) => {
    try {
      const res = await fetch(`/api/units/${unit._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      toast.success(`Vehicle status updated to ${newStatus}`);
      invalidateClientCache("units");
      fetchUnits(0, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to update status");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/units/${deleteTarget._id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete vehicle");

      if (data) {
        const newUnits = data.units.filter((u: any) => u._id !== deleteTarget._id);
        setData({ ...data, units: newUnits });
      }
      invalidateClientCache("units");
      toast.success(`${deleteTarget.make} ${deleteTarget.model} deleted successfully.`);
      setDeleteTarget(null);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-4">
        <div className="bg-card rounded-2xl border border-red-200 p-8 text-center max-w-md shadow-sm">
          <AlertCircle size={40} className="text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-text-primary mb-2">Connection Error</h2>
          <p className="text-sm text-text-secondary mb-4">{error}</p>
          <button
            onClick={() => {
              setError(null);
              fetchUnits();
            }}
            className="mt-4 px-4 py-2 bg-brand text-white rounded-xl text-sm font-semibold hover:bg-brand-dark cursor-pointer transition-colors shadow-sm"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const units = data?.units || [];

  const filteredUnits = units.filter((unit: any) => {
    const matchesSearch = matchesUnitSearch(unit, searchQuery);
    const matchesStatus = statusFilter === "All" || unit.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredUnits.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedUnits = filteredUnits.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-2">
          <div className="space-y-2">
            <div className="h-7 w-40 bg-gray-200 rounded-lg" />
            <div className="h-3.5 w-60 bg-gray-200 rounded-lg" />
          </div>
          <div className="h-10 w-32 bg-gray-200 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-card border border-border rounded-2xl h-[130px] p-5 animate-pulse">
              <div className="flex justify-between">
                <div className="w-11 h-11 bg-gray-200 rounded-xl mb-3" />
                <div className="w-16 h-8 bg-gray-100 rounded-md" />
              </div>
              <div className="w-24 h-4 bg-gray-200 rounded-md mb-2" />
              <div className="w-16 h-8 bg-gray-200 rounded-md" />
            </div>
          ))}
        </div>
        <div className="bg-card rounded-xl sm:rounded-2xl border border-border overflow-hidden h-[450px]">
          <div className="p-3 sm:p-4 border-b border-border flex justify-between bg-gray-50/30">
            <div className="h-9 w-56 bg-gray-200 rounded-xl" />
            <div className="h-9 w-24 bg-gray-200 rounded-xl" />
          </div>
          <div className="p-4 sm:p-6 space-y-3 sm:space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 w-full bg-gray-100 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const unitStats = {
    total: units.length,
    available: units.filter((u: any) => u.status === "Available").length,
    rented: units.filter((u: any) => u.status === "Rented").length,
    maintenance: units.filter((u: any) => u.status === "Maintenance").length,
  };

  const sparklineData = {
    total: [12, 12, 14, 15, 15, 16, 16],
    available: [6, 5, 8, 4, 6, 9, 8],
    rented: [5, 6, 5, 9, 7, 5, 6],
    maintenance: [1, 1, 1, 2, 2, 2, 2],
  };

  return (
    <div className="space-y-6">
      {/* ===== Summary Header ===== */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 animate-fade-in-up">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Vehicles & Fleet</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Manage fleet availability, daily rates, KM limits, service intervals, and documents.
          </p>
        </div>
        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={() => {
              setEditTarget(null);
              setIsUnitModalOpen(true);
            }}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark text-white px-4 sm:px-5 py-2.5 rounded-xl font-semibold text-sm shadow-sm hover:shadow transition-all cursor-pointer"
          >
            <Plus size={18} />
            <span>Add Vehicle</span>
          </button>
        </div>
      </div>

      {/* ===== Primary Stats Cards (Real Fleet Numbers + Blue/Green/Red Theme) ===== */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
        <div className="stagger-1">
          <StatCard
            icon={ExecutiveCarIcon}
            label="Total Fleet"
            value={unitStats.total}
            accentColor="#2563EB"
            sparkData={sparklineData.total}
            active={statusFilter === "All"}
            onClick={() => {
              setStatusFilter("All");
              setCurrentPage(1);
            }}
          />
        </div>
        <div className="stagger-2">
          <StatCard
            icon={CheckCircle}
            label="Available"
            value={unitStats.available}
            accentColor="#22C55E"
            sparkData={sparklineData.available}
            active={statusFilter === "Available"}
            onClick={() => {
              setStatusFilter((p) => (p === "Available" ? "All" : "Available"));
              setCurrentPage(1);
            }}
          />
        </div>
        <div className="stagger-3">
          <StatCard
            icon={Key}
            label="On Rent"
            value={unitStats.rented}
            accentColor="#0EA5E9"
            sparkData={sparklineData.rented}
            active={statusFilter === "Rented"}
            onClick={() => {
              setStatusFilter((p) => (p === "Rented" ? "All" : "Rented"));
              setCurrentPage(1);
            }}
          />
        </div>
        <div className="stagger-4">
          <StatCard
            icon={Wrench}
            label="In Maintenance"
            value={unitStats.maintenance}
            accentColor="#E53935"
            sparkData={sparklineData.maintenance}
            active={statusFilter === "Maintenance"}
            onClick={() => {
              setStatusFilter((p) => (p === "Maintenance" ? "All" : "Maintenance"));
              setCurrentPage(1);
            }}
          />
        </div>
      </div>

      {/* ===== Empty State ===== */}
      {!loading && units.length === 0 && !searchQuery && statusFilter === "All" && (
        <div className="flex flex-col items-center justify-center min-h-[50vh] bg-card rounded-xl sm:rounded-2xl border border-dashed border-border animate-fade-in-up stagger-2 p-6">
          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-gray-50/50 rounded-full flex items-center justify-center mb-5">
            <ExecutiveCarIcon size={36} className="text-brand" />
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-text-primary mb-2">No vehicles yet</h2>
          <p className="text-xs sm:text-sm text-text-secondary max-w-sm text-center mb-6 leading-relaxed">
            Your fleet is currently empty. Add your first vehicle to start managing rentals, service intervals, and rates.
          </p>
          <button
            onClick={() => {
              setEditTarget(null);
              setIsUnitModalOpen(true);
            }}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl font-semibold text-xs sm:text-sm transition-all shadow-sm cursor-pointer"
          >
            <Plus size={16} />
            <span>Add First Vehicle</span>
          </button>
        </div>
      )}

      {/* ===== Main Content Area ===== */}
      {!loading && (units.length > 0 || searchQuery || statusFilter !== "All") && (
        <div className="flex flex-col gap-5 animate-fade-in-up stagger-2">
          {/* Toolbar */}
          <div className="relative z-20 bg-card rounded-xl sm:rounded-2xl border border-border p-3 sm:p-4 shadow-xs sm:shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Search input with clear button */}
            <div className="relative flex-1 max-w-md w-full">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search make, model, plate, year, color, VIN..."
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

            {/* Right Controls: Status Filter + View Toggle */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Status Dropdown */}
              <div className="relative" ref={statusDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsStatusDropdownOpen((o) => !o)}
                  className="text-xs sm:text-sm border border-border rounded-xl px-3 py-2 text-text-secondary hover:bg-gray-50 flex items-center gap-2 font-medium transition-colors bg-white whitespace-nowrap shadow-xs cursor-pointer"
                >
                  <Filter size={14} className="text-text-muted" />
                  <span>{statusFilter === "All" ? "All Statuses" : statusFilter}</span>
                  <ChevronDown size={14} className="text-text-muted" />
                </button>
                {isStatusDropdownOpen && (
                  <div className="absolute top-full mt-2 right-0 w-44 bg-white border border-border rounded-xl shadow-lg z-50 py-1 overflow-hidden">
                    {[
                      { label: "All Statuses", val: "All", dot: "bg-gray-400" },
                      { label: "Available", val: "Available", dot: "bg-emerald-500" },
                      { label: "Rented", val: "Rented", dot: "bg-blue-500" },
                      { label: "Maintenance", val: "Maintenance", dot: "bg-red-500" },
                    ].map((item) => (
                      <button
                        key={item.val}
                        type="button"
                        onClick={() => {
                          setStatusFilter(item.val);
                          setIsStatusDropdownOpen(false);
                          setCurrentPage(1);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm hover:bg-gray-50 transition-colors cursor-pointer flex items-center gap-2 ${
                          statusFilter === item.val
                            ? "text-brand font-semibold bg-brand/5"
                            : "text-text-secondary"
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${item.dot} shrink-0`} />
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Empty Filter State */}
          {filteredUnits.length === 0 ? (
            <div className="bg-card rounded-2xl border border-border p-12 text-center shadow-xs">
              <ExecutiveCarIcon size={36} className="text-gray-300 mx-auto mb-3" />
              <h2 className="text-base sm:text-lg font-bold text-text-primary mb-1">
                No vehicles match your filter
              </h2>
              <p className="text-xs sm:text-sm text-text-muted mb-4">
                Try clearing search keywords or switching the status filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("All");
                  setCurrentPage(1);
                }}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-brand border border-brand/25 rounded-xl hover:bg-brand/5 transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          ) : (
            /* ===== REFINED TABLE VIEW (Matches Clients Table Typography & Spacing) ===== */
            <div className="bg-card rounded-xl sm:rounded-2xl border border-border shadow-xs sm:shadow-sm overflow-hidden card-hover">
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] sm:text-xs md:text-sm">
                  <thead>
                    <tr className="border-b border-border bg-gray-50/75 text-[9.5px] sm:text-[11px] md:text-xs text-text-muted font-semibold uppercase tracking-wider">
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 min-w-[190px] sm:min-w-[230px]">Vehicle</th>
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Plate &amp; Docs</th>
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Mileage &amp; Service</th>
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Rate &amp; Limit</th>
                      <th className="text-left py-2 sm:py-2.5 px-2 whitespace-nowrap w-[96px] sm:w-[120px]">Status</th>
                      <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {paginatedUnits.map((unit: any, idx: number) => {
                      const { currentKm, nextVidange, remaining } = getVidangeMetrics(unit);
                      const regInfo = getDocExpiryInfo(unit.registrationExpiry);
                      const insInfo = getDocExpiryInfo(unit.insuranceExpiry);
                      const regTextClass =
                        regInfo?.status === "expired"
                          ? "text-red-600 font-semibold"
                          : regInfo?.status === "soon"
                          ? "text-blue-600 font-semibold"
                          : "text-text-muted";
                      const insTextClass =
                        insInfo?.status === "expired"
                          ? "text-red-600 font-semibold"
                          : insInfo?.status === "soon"
                          ? "text-blue-600 font-semibold"
                          : "text-text-muted";

                      return (
                        <tr
                          key={unit._id}
                          onClick={() => router.push(`/units/${unit._id}`)}
                          className="bg-white hover:bg-gray-50/75 transition-colors animate-fade-in-up cursor-pointer"
                          style={{ animationDelay: `${idx * 0.04 + 0.08}s` }}
                        >
                          {/* Vehicle Column */}
                          <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 min-w-[190px] sm:min-w-[230px]">
                            <div className="flex items-center gap-2.5 sm:gap-3">
                              <UnitThumbnail unit={unit} />
                              <div className="flex-1 min-w-0">
                                <span
                                  className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm block truncate leading-tight"
                                  title={`${unit.make} ${unit.model}`}
                                >
                                  {unit.make} {unit.model}
                                </span>
                                <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 truncate leading-tight">
                                  {[unit.color, unit.year, unit.transmission || "Auto", unit.fuelType || "Petrol"]
                                    .filter(Boolean)
                                    .join(" • ")}
                                </p>
                              </div>
                            </div>
                          </td>

                          {/* Plate & Docs Column (Clean Inter Typography matching Clients) */}
                          <td className="py-2 sm:py-2.5 px-2.5 sm:px-4">
                            <p className="font-medium text-text-secondary text-[11px] sm:text-xs md:text-sm leading-tight whitespace-nowrap">
                              {unit.plate || "No Plate"}
                            </p>
                            {(regInfo || insInfo) && (
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5 text-[9.5px] sm:text-[11px] leading-tight">
                                {regInfo && (
                                  <span className={regTextClass} title={regInfo.title}>
                                    Reg: {regInfo.label}
                                  </span>
                                )}
                                {insInfo && (
                                  <span className={insTextClass} title={insInfo.title}>
                                    Ins: {insInfo.label}
                                  </span>
                                )}
                              </div>
                            )}
                            {unit.owner && (
                              <p
                                className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 truncate max-w-[200px] leading-tight"
                                title={`Owner: ${unit.owner}`}
                              >
                                Owner: {unit.owner}
                              </p>
                            )}
                          </td>

                          {/* Mileage & Service Column */}
                          <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                            <p className="font-medium text-text-secondary text-[11px] sm:text-xs md:text-sm flex items-center gap-1.5 tabular-nums">
                              <Gauge size={12} className="text-text-muted shrink-0" />
                              {currentKm.toLocaleString()} km
                            </p>
                            <p
                              className={`text-[9.5px] sm:text-[11px] mt-0.5 flex items-center gap-1 leading-tight ${
                                remaining <= 0
                                  ? "text-red-600 font-semibold"
                                  : remaining <= 1500
                                  ? "text-blue-600 font-semibold"
                                  : "text-emerald-600 font-medium"
                              }`}
                              title={
                                remaining <= 0
                                  ? `Oil change overdue by ${Math.abs(remaining).toLocaleString()} km`
                                  : `Next oil change at ${nextVidange.toLocaleString()} km`
                              }
                            >
                              {remaining <= 0 ? (
                                <>
                                  <AlertCircle size={10} className="shrink-0" />
                                  <span>Overdue {Math.abs(remaining).toLocaleString()} km</span>
                                </>
                              ) : (
                                <>
                                  <Wrench size={10} className="shrink-0" />
                                  <span>Vidange {remaining.toLocaleString()} km</span>
                                </>
                              )}
                            </p>
                          </td>

                          {/* Rate & Limit Column */}
                          <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                            <p className="font-medium text-text-secondary text-[11px] sm:text-xs md:text-sm leading-tight">
                              {Number(unit.dailyRate) > 0
                                ? `AED ${Number(unit.dailyRate).toLocaleString()} / day`
                                : "Set rate"}
                            </p>
                            <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 leading-tight">
                              {unit.dailyKmLimit
                                ? `${Number(unit.dailyKmLimit).toLocaleString()} km/day`
                                : "Unlimited km"}
                              {Number(unit.pricePerExtraKm) > 0
                                ? ` • +AED ${unit.pricePerExtraKm}/km`
                                : ""}
                            </p>
                          </td>

                          {/* Status Column */}
                          <td
                            className="py-2 sm:py-2.5 px-2 whitespace-nowrap w-[96px] sm:w-[120px]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="w-[92px] sm:w-[116px] max-w-[116px]">
                              <select
                                value={unit.status}
                                onChange={(e) => handleStatusChange(unit, e.target.value)}
                                className={`text-[9.5px] sm:text-[11px] font-semibold px-1 sm:px-2 py-0.5 rounded border focus:outline-none focus:ring-1 cursor-pointer shadow-2xs transition-colors w-full ${getStatusClasses(
                                  unit.status
                                )}`}
                              >
                                <option value="Available" className="bg-white text-gray-900">
                                  Available
                                </option>
                                <option value="Rented" className="bg-white text-gray-900">
                                  Rented
                                </option>
                                <option value="Maintenance" className="bg-white text-gray-900">
                                  Maintenance
                                </option>
                              </select>
                            </div>
                          </td>

                          {/* Actions Column */}
                          <td
                            className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-1 sm:gap-1.5 transition-opacity">
                              {unit.status === "Available" && (
                                <Link
                                  href={`/bookings/new?unitId=${unit._id}`}
                                  className="p-1 sm:p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                  title="Book this vehicle now"
                                >
                                  <CalendarPlus size={14} />
                                </Link>
                              )}
                              <button
                                type="button"
                                className="p-1 sm:p-1.5 text-text-muted hover:text-brand hover:bg-brand/10 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                title="View Vehicle Details"
                                onClick={() => router.push(`/units/${unit._id}`)}
                              >
                                <Eye size={14} />
                              </button>
                              <button
                                type="button"
                                className="p-1 sm:p-1.5 text-text-muted hover:text-blue-600 hover:bg-blue-50 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                title="Edit Vehicle"
                                onClick={() => {
                                  setEditTarget(unit);
                                  setIsUnitModalOpen(true);
                                }}
                              >
                                <Edit size={14} />
                              </button>
                              <div className="w-px h-3.5 sm:h-4 bg-border mx-0.5" />
                              <button
                                type="button"
                                className="p-1 sm:p-1.5 text-text-muted hover:text-red-600 hover:bg-red-50 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                title="Delete Vehicle"
                                onClick={() => setDeleteTarget(unit)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <TablePagination
                currentPage={safePage}
                totalPages={totalPages}
                totalItems={filteredUnits.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(limit) => {
                  setItemsPerPage(limit);
                  setCurrentPage(1);
                }}
              />
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Unit Modal */}
      <CreateUnitModal
        isOpen={isUnitModalOpen}
        unitToEdit={editTarget}
        onClose={() => {
          setIsUnitModalOpen(false);
          setEditTarget(null);
        }}
        onSuccess={() => {
          setIsUnitModalOpen(false);
          toast.success(`Vehicle ${editTarget ? "updated" : "added"} successfully!`);
          setEditTarget(null);
          invalidateClientCache("units");
          fetchUnits();
        }}
      />

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-card w-full max-w-sm rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden border border-border p-6 sm:p-8 text-center bg-white">
            <div className="w-14 h-14 sm:w-16 sm:h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4 sm:mb-5 border border-red-100">
              <AlertCircle size={26} className="text-red-500" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-2">Delete Vehicle</h3>
            <p className="text-xs sm:text-sm text-gray-500 mb-6 sm:mb-8 leading-relaxed">
              Are you sure you want to delete vehicle{" "}
              <strong className="text-gray-900 font-bold">
                {deleteTarget.make} {deleteTarget.model}
              </strong>
              {deleteTarget.plate ? ` (Plate: ${deleteTarget.plate})` : ""}? This action cannot be undone.
            </p>
            <div className="flex gap-2.5 sm:gap-3 justify-center">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold text-gray-600 border border-gray-200 rounded-xl hover:bg-gray-50 hover:text-gray-900 cursor-pointer transition-colors w-full bg-white shadow-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold text-white bg-red-500 hover:bg-red-600 rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-2 w-full disabled:opacity-50 shadow-xs shadow-red-500/20"
              >
                {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
