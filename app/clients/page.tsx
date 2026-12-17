"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Search,
  Plus,
  Edit,
  Trash2,
  Eye,
  Mail,
  Phone,
  FileText,
  Users,
  UserPlus,
  AlertCircle,
  Loader2,
  Building2,
} from "lucide-react";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import { useToast } from "@/components/providers/ToastProvider";
import CreateClientModal from "@/components/modals/CreateClientModal";
import CreateCompanyModal from "@/components/modals/CreateCompanyModal";
import { useRouter } from "next/navigation";
import { getClientCache, setClientCache, invalidateClientCache } from "@/lib/client-cache";

const getInitials = (name: string) => {
  if (!name) return "";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();
};

const getAvatarColor = (name: string, indexOrSeed?: number | string) => {
  const colors = [
    "bg-rose-100 text-rose-700 border border-rose-200/60",
    "bg-emerald-100 text-emerald-700 border border-emerald-200/60",
    "bg-blue-100 text-blue-700 border border-blue-200/60",
    "bg-purple-100 text-purple-700 border border-purple-200/60",
    "bg-teal-100 text-teal-700 border border-teal-200/60",
    "bg-blue-100 text-blue-700 border border-blue-200/60",
    "bg-pink-100 text-pink-700 border border-pink-200/60",
    "bg-indigo-100 text-indigo-700 border border-indigo-200/60",
    "bg-lime-100 text-lime-700 border border-lime-200/60",
    "bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-200/60",
  ];
  const str = `${name || ""}-${indexOrSeed ?? ""}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return colors[hash % colors.length];
};

// Status badge styling matching drivers page
const getClientStatusClasses = (status: string) => {
  switch (status) {
    case "Active":
      return "bg-emerald-50 text-emerald-700 border-emerald-300 focus:ring-emerald-300";
    case "Deactivated":
    default:
      return "bg-gray-50 text-gray-700 border-gray-300 focus:ring-gray-300";
  }
};

const DEFAULT_CLIENTS_CACHE_KEY = "clients:1:10:";
const getClientsCacheKey = (page: number, limit: number, search: string) =>
  `clients:${page}:${limit}:${search}`;

export default function ClientsPage() {
  const cachedData = typeof window !== "undefined" ? getClientCache<{ clients: any[]; stats: any; totalCount?: number; totalPages?: number }>(DEFAULT_CLIENTS_CACHE_KEY) : null;
  const [data, setData] = useState<{ clients: any[]; stats: any; totalCount?: number; totalPages?: number } | null>(cachedData);
  const [loading, setLoading] = useState(!cachedData);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const toast = useToast();
  const router = useRouter();

  const abortControllerRef = useRef<AbortController | null>(null);
  const hasDataRef = useRef(Boolean(data));
  hasDataRef.current = Boolean(data);
  const queryParamsRef = useRef({ currentPage, itemsPerPage, debouncedSearch });
  queryParamsRef.current = { currentPage, itemsPerPage, debouncedSearch };

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDebouncedSearch("");
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearch(trimmed);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchClients = useCallback(async (retryCount = 0, silent = false) => {
    const MAX_RETRIES = 3;
    const { currentPage: p, itemsPerPage: l, debouncedSearch: q } = queryParamsRef.current;
    const cacheKey = getClientsCacheKey(p, l, q);
    const cachedHit = getClientCache<{ clients: any[]; stats: any; totalCount?: number; totalPages?: number }>(cacheKey);

    if (cachedHit) {
      setData(cachedHit);
      setLoading(false);
    }

    const hasExistingData = Boolean(hasDataRef.current || cachedHit);
    if (!silent && !hasExistingData) {
      setLoading(true);
    } else if (!silent) {
      setIsFetching(true);
    }

    if (retryCount === 0 && abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const qs = new URLSearchParams({
        page: String(p),
        limit: String(l),
      });
      if (q) qs.set("search", q);

      const res = await fetch(`/api/clients?${qs.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Failed to fetch clients data (${res.status})`);
      const json = await res.json();
      const formatted = Array.isArray(json) ? { clients: json, stats: {}, totalCount: json.length, totalPages: 1 } : json;
      setData(formatted);
      setClientCache(cacheKey, formatted);
      setError(null);
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      console.error(`Clients fetch error (attempt ${retryCount + 1}):`, err);
      if (retryCount < MAX_RETRIES) {
        const delay = Math.min(1000 * Math.pow(2, retryCount), 4000);
        await new Promise((res) => setTimeout(res, delay));
        return fetchClients(retryCount + 1, silent);
      }
      if (!silent && !hasExistingData) setError(err.message);
    } finally {
      setLoading(false);
      setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    fetchClients(0, Boolean(getClientCache(getClientsCacheKey(currentPage, itemsPerPage, debouncedSearch))));
  }, [currentPage, itemsPerPage, debouncedSearch, fetchClients]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("action") === "add-client") {
        setEditTarget(null);
        setIsModalOpen(true);
      } else if (params.get("action") === "add-company") {
        setEditTarget(null);
        setIsCompanyModalOpen(true);
      }
    }
    return () => {
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, []);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      const res = await fetch(`/api/clients/${deleteTarget._id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const resJson = await res.json();
        throw new Error(resJson.error || "Failed to delete customer");
      }

      if (data) {
        const newClients = data.clients.filter(
          (c: any) => c._id !== deleteTarget._id
        );
        setData({
          ...data,
          clients: newClients,
          totalCount: Math.max(0, (data.totalCount ?? newClients.length) - 1),
        });
      }
      invalidateClientCache("clients");
      toast.success(`${deleteTarget.name} deleted successfully.`);
      setDeleteTarget(null);
      fetchClients(0, true);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const handleStatusChange = async (client: any, newStatus: string) => {
    try {
      const res = await fetch(`/api/clients/${client._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const resJson = await res.json();
        throw new Error(resJson.error || "Failed to update customer status");
      }
      toast.success(`Customer status updated to ${newStatus}`);
      invalidateClientCache("clients");
      fetchClients(0, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to update customer status");
    }
  };

  const handleViewClient = (client: any) => {
    try {
      sessionStorage.setItem(`cached_client_${client._id}`, JSON.stringify(client));
    } catch {}
    router.push(`/clients/${client._id}`);
  };

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="bg-white rounded-xl border border-red-200 p-8 text-center max-w-md shadow-sm">
          <AlertCircle size={40} className="text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-gray-900 mb-2">Error</h2>
          <p className="text-sm text-gray-500">{error}</p>
          <button
            onClick={() => {
              setError(null);
              fetchClients();
            }}
            className="mt-4 px-4 py-2 bg-brand text-white rounded-lg text-sm font-semibold hover:bg-red-700 cursor-pointer transition-colors shadow-sm"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const clients = data?.clients || [];
  const stats = data?.stats || {};

  const filteredClients = clients;
  const totalItems = data?.totalCount ?? clients.length;
  const totalPages = Math.max(1, data?.totalPages ?? Math.ceil(totalItems / itemsPerPage));
  const paginatedClients = clients;
  const showZeroTotalState =
    !loading &&
    !isFetching &&
    clients.length === 0 &&
    (stats.totalCustomers ?? 0) === 0 &&
    !searchQuery &&
    !debouncedSearch;

  const sparklineData = {
    total: [120, 125, 132, 138, 145, 152, 160],
    active: [45, 48, 52, 50, 55, 60, 65],
    rentals: [10, 14, 18, 16, 22, 25, 28],
    new: [5, 8, 12, 7, 15, 10, 14],
  };

  return (
    <div className="space-y-6">
      {/* ===== Summary Header (Matches Bookings Page) ===== */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 animate-fade-in-up">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Customers</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Manage customer profiles, documents, and rental history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <button
            onClick={() => {
              setEditTarget(null);
              setIsCompanyModalOpen(true);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-white hover:bg-gray-50 text-brand border border-brand/30 px-4 py-2.5 sm:py-3 rounded-xl font-semibold text-sm shadow-2xs transition-all cursor-pointer"
          >
            <Building2 size={18} />
            <span>Add Company (B2B)</span>
          </button>
          <button
            onClick={() => {
              setEditTarget(null);
              setIsModalOpen(true);
            }}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark text-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl font-semibold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            <Plus size={18} />
            <span>Add Customer (B2C)</span>
          </button>
        </div>
      </div>

      {/* Stats */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-fade-in-up stagger-1">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-card border border-border rounded-2xl h-[130px] p-5 animate-pulse">
              <div className="flex justify-between">
                <div className="w-11 h-11 bg-gray-200 rounded-xl mb-3"></div>
                <div className="w-16 h-8 bg-gray-100 rounded-md"></div>
              </div>
              <div className="w-24 h-4 bg-gray-200 rounded-md mb-2"></div>
              <div className="w-16 h-8 bg-gray-200 rounded-md"></div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-fade-in-up stagger-1">
          <div className="stagger-1">
            <StatCard
              icon={Users}
              label="Total Customers"
              value={stats.totalCustomers ?? 0}
              change={12}
              subtitle="vs last month"
              accentColor="#3B82F6"
              sparkData={sparklineData.total}
            />
          </div>
          <div className="stagger-2">
            <StatCard
              icon={UserPlus}
              label="New This Month"
              value={stats.newThisMonth ?? 0}
              change={8}
              subtitle="vs last month"
              accentColor="#22C55E"
              sparkData={sparklineData.new}
            />
          </div>
          <div className="stagger-3">
            <StatCard
              icon={FileText}
              label="Active Rentals"
              value={stats.activeRentals ?? 0}
              change={5}
              subtitle="vs last month"
              accentColor="#8B5CF6"
              sparkData={sparklineData.rentals}
            />
          </div>
        </div>
      )}

      {/* Loading table skeleton */}
      {loading && (
        <div className="grid grid-cols-12 gap-6 animate-fade-in-up stagger-2">
          <div className="col-span-12">
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="flex items-center gap-4 px-5 py-4 border-b border-gray-50 animate-pulse"
                >
                  <div className="w-10 h-10 bg-gray-100 rounded-full"></div>
                  <div className="flex-1 space-y-2">
                    <div className="w-32 h-4 bg-gray-200 rounded-full"></div>
                    <div className="w-48 h-3 bg-gray-100 rounded-full"></div>
                  </div>
                  <div className="w-24 h-4 bg-gray-100 rounded-full"></div>
                  <div className="w-16 h-6 bg-gray-100 rounded-md"></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {showZeroTotalState && (
        <div className="flex flex-col items-center justify-center min-h-[50vh] bg-white rounded-2xl border border-dashed border-gray-300">
          <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
            <Users size={32} className="text-gray-300" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">
            No customers found
          </h2>
          <p className="text-gray-500 mb-6 text-center max-w-sm">
            You haven't added any customers yet. Add your first customer to get
            started.
          </p>
          <button
            onClick={() => {
              setEditTarget(null);
              setIsModalOpen(true);
            }}
            className="bg-brand hover:bg-brand-dark text-white text-sm font-semibold px-6 py-2.5 rounded-xl transition-colors cursor-pointer shadow-sm flex items-center gap-2"
          >
            <Plus size={16} /> Add First Customer
          </button>
        </div>
      )}

      {/* Data Loaded Table */}
      {!loading && !showZeroTotalState && (
        <div className="grid grid-cols-12 gap-6 animate-fade-in-up stagger-2">
          <div className="col-span-12 flex flex-col gap-6">
            {/* Toolbar (Matches Bookings Page) */}
            <div className="relative z-20 bg-card rounded-xl sm:rounded-2xl border border-border p-3 sm:p-4 shadow-xs sm:shadow-sm flex flex-col sm:flex-row justify-between gap-3 sm:gap-4 card-hover">
              <div className="relative max-w-sm w-full">
                <input
                  type="text"
                  placeholder="Search by name, ID, or license..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full text-xs sm:text-sm border border-border rounded-xl pl-9 sm:pl-10 pr-3.5 sm:pr-4 py-2 sm:py-2.5 bg-white text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all shadow-xs"
                />
                <Search size={15} className="absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
              </div>
            </div>

            {/* Table (Matches Bookings Page Table Style & Responsive UX) */}
            <div className={`bg-card rounded-xl sm:rounded-2xl border border-border shadow-xs sm:shadow-sm overflow-hidden card-hover transition-opacity ${isFetching ? "opacity-65" : ""}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] sm:text-xs md:text-sm">
                  <thead>
                    <tr className="border-b border-border bg-gray-50/75 text-[9.5px] sm:text-[11px] md:text-xs text-text-muted font-semibold uppercase tracking-wider">
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 min-w-[150px] sm:min-w-[220px]">Customer</th>
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">Contact</th>
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">License / ID</th>
                      <th className="text-left py-2 sm:py-2.5 px-2 whitespace-nowrap w-[96px] sm:w-[120px]">Status</th>
                      <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {filteredClients.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 px-5 text-center">
                          <div className="flex flex-col items-center justify-center">
                            <Users size={32} className="text-gray-300 mb-4" />
                            <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-1.5">No customers found</h2>
                            <p className="text-gray-500 text-xs sm:text-sm mb-4">No customers match your search criteria.</p>
                            <button
                              type="button"
                              onClick={() => { setSearchQuery(""); setCurrentPage(1); }}
                              className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-brand border border-brand/20 rounded-lg hover:bg-brand/5 transition-colors cursor-pointer"
                            >
                              Clear Search
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedClients.map((client: any, idx: number) => (
                        <tr
                          key={client._id}
                          onMouseEnter={() => router.prefetch(`/clients/${client._id}`)}
                          onClick={() => handleViewClient(client)}
                          className="bg-white hover:bg-gray-50/75 transition-colors animate-fade-in-up cursor-pointer"
                          style={{ animationDelay: `${idx * 0.04 + 0.08}s` }}
                        >
                          {/* Customer Column */}
                          <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 min-w-[150px] sm:min-w-[220px]">
                            <div className="flex items-center gap-2 sm:gap-2.5">
                              <div
                                className={`w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-[10px] sm:text-xs shrink-0 shadow-xs ${getAvatarColor(client.companyName || client.name, client._id || idx)}`}
                              >
                                {getInitials(client.companyName || client.name)}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                                  <span className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm break-words leading-tight" title={client.companyName || client.name}>
                                    {client.companyName || client.name}
                                  </span>
                                  {(client.customerType === "B2B" || client.clientType === "Corporate" || Boolean(client.companyName)) ? (
                                    <span className="text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full whitespace-nowrap bg-brand/10 text-brand border border-brand/25">
                                      B2B (شركة)
                                    </span>
                                  ) : client.clientType ? (
                                    <span className={`text-[9px] sm:text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full whitespace-nowrap ${
                                      client.clientType === "Tourist"
                                        ? "bg-purple-50 text-purple-700 border border-purple-200"
                                        : "bg-blue-50 text-blue-700 border border-blue-200"
                                    }`}>
                                      {client.clientType === "Tourist" ? "Tourist (سائح)" : "Resident (مقيم)"}
                                    </span>
                                  ) : null}
                                </div>
                                <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 break-words leading-tight">
                                  {client.nationality || (client.idNumber ? `ID: ${client.idNumber}` : "Customer")}
                                </p>
                                {(client.docStatus === "expired" || client.docStatus === "expiring" || Number(client.openBalance || 0) > 0) && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {client.docStatus === "expired" && (
                                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                                        Doc Expired
                                      </span>
                                    )}
                                    {client.docStatus === "expiring" && (
                                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                        Doc Expiring &lt;30d
                                      </span>
                                    )}
                                    {Number(client.openBalance || 0) > 0 && (
                                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 border border-zinc-200">
                                        Due AED {Number(client.openBalance).toLocaleString()}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Contact Column */}
                          <td className="py-2 sm:py-2.5 px-2.5 sm:px-4">
                            <p className="font-medium text-text-secondary text-[11px] sm:text-xs md:text-sm flex items-center gap-1.5 whitespace-nowrap">
                              <Phone size={11} className="text-text-muted shrink-0" />
                              {client.phone}
                            </p>
                            <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 flex items-center gap-1.5">
                              <Mail size={11} className="text-text-muted shrink-0" />
                              <span className="truncate max-w-[150px] sm:max-w-[200px]">{client.email || "No email"}</span>
                            </p>
                          </td>

                          {/* License / ID Column */}
                          <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                            <p className="font-medium text-text-secondary text-[11px] sm:text-xs md:text-sm">
                              {client.licenseNumber || client.idNumber || "N/A"}
                            </p>
                            <p className="text-text-muted text-[9.5px] sm:text-[11px] mt-0.5">
                              {client.licenseExpiry
                                ? `Exp: ${new Date(client.licenseExpiry).toLocaleDateString("en-GB")}`
                                : client.idNumber
                                ? `ID: ${client.idNumber}`
                                : "No expiry"}
                            </p>
                          </td>

                          {/* Status Column */}
                          <td className="py-2 sm:py-2.5 px-2 whitespace-nowrap w-[96px] sm:w-[120px]">
                            <div className="w-[92px] sm:w-[116px] max-w-[116px]" onClick={(e) => e.stopPropagation()}>
                              <select
                                value={client.status || "Active"}
                                onChange={(e) => handleStatusChange(client, e.target.value)}
                                className={`text-[9.5px] sm:text-[11px] font-semibold px-1 sm:px-2 py-0.5 rounded border focus:outline-none focus:ring-1 cursor-pointer shadow-2xs transition-colors w-full ${getClientStatusClasses(client.status)}`}
                              >
                                <option value="Active" className="bg-white text-gray-900">Active</option>
                                <option value="Deactivated" className="bg-white text-gray-900">Deactivated</option>
                              </select>
                            </div>
                          </td>

                          {/* Actions Column */}
                          <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1 sm:gap-1.5 transition-opacity">
                              <button
                                type="button"
                                className="p-1 sm:p-1.5 text-text-muted hover:text-brand hover:bg-brand/10 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                title="View Details"
                                onMouseEnter={() => router.prefetch(`/clients/${client._id}`)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleViewClient(client);
                                }}
                              >
                                <Eye size={14} />
                              </button>
                              <button
                                type="button"
                                className="p-1 sm:p-1.5 text-text-muted hover:text-blue-600 hover:bg-blue-50 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                title="Edit Customer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditTarget(client);
                                  const isCorp = client.customerType === "B2B" || client.clientType === "Corporate" || Boolean(client.companyName);
                                  if (isCorp) {
                                    setIsCompanyModalOpen(true);
                                  } else {
                                    setIsModalOpen(true);
                                  }
                                }}
                              >
                                <Edit size={14} />
                              </button>
                              <div className="w-px h-3.5 sm:h-4 bg-border mx-0.5" />
                              <button
                                type="button"
                                className="p-1 sm:p-1.5 text-text-muted hover:text-red-600 hover:bg-red-50 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                title="Delete Customer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteTarget(client);
                                }}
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

              {/* Pagination */}
              <TablePagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={totalItems}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(limit) => {
                  setItemsPerPage(limit);
                  setCurrentPage(1);
                }}
                itemLabel="customers"
              />
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Client Modal */}
      <CreateClientModal
        isOpen={isModalOpen}
        clientToEdit={editTarget}
        onClose={() => {
          setIsModalOpen(false);
          setEditTarget(null);
        }}
        onSuccess={() => {
          setIsModalOpen(false);
          toast.success(
            `Customer ${editTarget ? "updated" : "added"} successfully!`
          );
          setEditTarget(null);
          invalidateClientCache("clients");
          fetchClients();
        }}
      />

      {/* Create/Edit B2B Company Modal */}
      <CreateCompanyModal
        isOpen={isCompanyModalOpen}
        companyToEdit={editTarget}
        onClose={() => {
          setIsCompanyModalOpen(false);
          setEditTarget(null);
        }}
        onSuccess={() => {
          setIsCompanyModalOpen(false);
          setEditTarget(null);
          invalidateClientCache("clients");
          fetchClients();
        }}
      />

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-card w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-border p-8 text-center bg-white transform transition-all scale-100">
            <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-5 border border-red-100">
              <AlertCircle size={28} className="text-red-500" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">
              Delete Customer
            </h3>
            <p className="text-sm text-gray-500 mb-8 leading-relaxed">
              Are you sure you want to delete customer{" "}
              <strong className="text-gray-900 font-bold">{deleteTarget.name}</strong>
              {deleteTarget.phone ? ` (${deleteTarget.phone})` : ""}? This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-5 py-2.5 text-sm font-semibold text-gray-600 border border-gray-200 rounded-xl hover:bg-gray-50 hover:text-gray-900 cursor-pointer transition-colors w-full bg-white shadow-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-red-500 hover:bg-red-600 rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-2 w-full disabled:opacity-50 shadow-sm shadow-red-500/20"
              >
                {deleting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Trash2 size={16} />
                )}{" "}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
