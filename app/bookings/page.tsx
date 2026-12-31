"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { 
  Search, 
  Filter, 
  Plus, 
  FileText, 
  Download, 
  Edit, 
  ChevronDown, 
  FileSignature, 
  Calendar, 
  AlertCircle, 
  Loader2, 
  Trash2, 
  ArrowLeftRight,
  UserCheck,
  CheckCircle,
  CheckCircle2,
  XCircle,
  Eye,
  Clock,
  Send,
  Camera,
  ShieldAlert,
  Link2,
} from "lucide-react";
import StatCard from "@/components/ui/StatCard";
import TablePagination from "@/components/ui/TablePagination";
import ContractDetailsModal from "@/components/modals/ContractDetailsModal";
import {
  HandoverGmailButton,
  HandoverGmailSentUpdate,
  HANDOVER_EMAIL_BROADCAST_CHANNEL,
  HANDOVER_EMAIL_STORAGE_KEY,
} from "@/components/ui/HandoverGmailButton";
import { getClientCache, setClientCache, invalidateClientCache } from "@/lib/client-cache";

import { useToast } from "@/components/providers/ToastProvider";
import { getBusinessTodayISO, formatDateToInput, formatDateWords, getBusinessTimeFormatted } from "@/lib/date-utils";

// Helper for generating initials for avatars (matches clients page)
const getInitials = (name: string) => {
  return name
    ? name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .substring(0, 2)
        .toUpperCase()
    : "?";
};

// Helper to check if a contract is a Shop/Showroom pickup contract vs Driver delivery
const isShopContract = (c: any): boolean => {
  if (c.contractType === "Shop" || c.contractType === "Personalized") return true;
  if (c.contractType === "Delivery") return false;
  // Fallback for legacy contracts without contractType
  const hasDriver = !!(c.deliveryDriverId || c.driverId || (c.deliveryDriver && c.deliveryDriver !== "None" && c.deliveryDriver !== "Self-drive (Client Pick Up)"));
  return !hasDriver;
};

const isPersonalizedContract = (c: any): boolean => {
  return Boolean(
    c?.contractType === "Personalized" ||
    c?.personalizedPersonName ||
    c?.deliveryDriver === "Personal Use"
  );
};

// Vibrant avatar colors with full string + seed hash so every circle gets a distinct color
const getAvatarColor = (name: string, seed?: string | number) => {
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
  const str = `${name || ""}-${seed ?? ""}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return colors[hash % colors.length];
};

// Status badge styling with vibrant, professional colors
const getStatusClasses = (status: string) => {
  switch (status) {
    case "Active":
      return "bg-blue-50 text-blue-700 border-blue-300 focus:ring-blue-300";
    case "Completed":
      return "bg-emerald-50 text-emerald-700 border-emerald-300 focus:ring-emerald-300";
    case "Cancelled":
      return "bg-red-50 text-red-700 border-red-300 focus:ring-red-300";
    case "Draft":
    default:
      return "bg-blue-50 text-blue-700 border-blue-300 focus:ring-blue-300";
  }
};

const getPaymentBadge = (status: string) => {
  if (status === "Paid") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "bg-blue-50 text-blue-700 border-blue-200";
};

const getCarStatusBadge = (status: string) => {
  if (status === "Delivered") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "Returned") return "bg-blue-50 text-blue-700 border-blue-200";
  return "bg-blue-50 text-blue-700 border-blue-200";
};

const DEFAULT_CONTRACTS_CACHE_KEY = "contracts:1:10:All:";
const getContractsCacheKey = (page: number, limit: number, status: string, search: string) =>
  `contracts:${page}:${limit}:${status}:${search}`;

export default function ContractsPage() {
  const cachedData = typeof window !== "undefined" ? getClientCache<{ contracts: any[], stats: any, totalCount?: number, totalPages?: number }>(DEFAULT_CONTRACTS_CACHE_KEY) : null;
  const [data, setData] = useState<{ contracts: any[], stats: any, totalCount?: number, totalPages?: number } | null>(cachedData);
  const [loading, setLoading] = useState(!cachedData);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [contractToDelete, setContractToDelete] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const [selectedContractForDetails, setSelectedContractForDetails] = useState<any | null>(null);

  
  // Pagination (matches fleet/clients page UI/UX)
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const router = useRouter();
  const toast = useToast();
  const [deliveringContractId, setDeliveringContractId] = useState<string | null>(null);
  const [dispatchingContractId, setDispatchingContractId] = useState<string | null>(null);
  const [signingLinkContractId, setSigningLinkContractId] = useState<string | null>(null);

  const handleCopyRemoteSignLink = async (contract: any) => {
    setSigningLinkContractId(contract._id);
    try {
      const res = await fetch(`/api/contracts/${contract._id}/remote-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sendWhatsApp: false }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Failed to generate remote signing link");
        return;
      }
      if (json.signUrl && navigator.clipboard) {
        await navigator.clipboard.writeText(json.signUrl);
      }
      toast.success(
        json.alreadySigned
          ? "Remote Sign & Pay link copied (already signed by client)."
          : "Remote Sign & Pay link copied! Share it with the client via WhatsApp."
      );
    } finally {
      setSigningLinkContractId(null);
    }
  };

  const handleOpenHandoverPage = (contract: any) => {
    // If contract is already delivered, allow editing handover immediately without restriction
    if (contract.deliveryStatus === "Delivered") {
      router.push(`/bookings/handover?contractId=${contract._id}`);
      return;
    }

    const dubaiTodayISO = getBusinessTodayISO();
    const rawStart = contract.rawStartDate || contract.startDate;
    const contractStartISO = formatDateToInput(rawStart);

    if (contractStartISO > dubaiTodayISO) {
      const formattedDate = formatDateWords(rawStart);
      toast.error(`Handover can only be confirmed on the day of start (${formattedDate}). (لا يمكن تأكيد تسليم السيارة قبل حلول تاريخ بدء العقد)`);
      return;
    }

    router.push(`/bookings/handover?contractId=${contract._id}`);
  };



  const handleDispatchContract = async (contract: any) => {
    try {
      setDispatchingContractId(contract._id);
      const res = await fetch(`/api/contracts/${contract._id}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to dispatch contract");
      }
      const driverName = contract.deliveryDriver || contract.driver || "driver";
      toast.success(`Booking dispatched to ${driverName}! Task sent to driver.`);
      invalidateClientCache("contracts");
      fetchContracts(0, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to dispatch contract");
    } finally {
      setDispatchingContractId(null);
    }
  };

  const handleBookingEmailSent = useCallback((update: HandoverGmailSentUpdate) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        contracts: prev.contracts.map((c) =>
          String(c._id) === String(update.contractId)
            ? {
                ...c,
                handoverEmailSent: update.handoverEmailSent,
                ...(update.handoverEmailSentAt ? { handoverEmailSentAt: update.handoverEmailSentAt } : {}),
                ...(update.handoverEmailSentTo !== undefined ? { handoverEmailSentTo: update.handoverEmailSentTo } : {}),
                ...(update.handoverEmailSentByRole ? { handoverEmailSentByRole: update.handoverEmailSentByRole } : {}),
                ...(update.handoverEmailSentBy !== undefined ? { handoverEmailSentBy: update.handoverEmailSentBy } : {}),
              }
            : c
        ),
      };
    });
    invalidateClientCache("contracts");
  }, []);

  const lastFetchRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const hasDataRef = useRef(Boolean(data));
  hasDataRef.current = Boolean(data);
  const queryParamsRef = useRef({ currentPage, itemsPerPage, statusFilter, debouncedSearch });
  queryParamsRef.current = { currentPage, itemsPerPage, statusFilter, debouncedSearch };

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

  const fetchContracts = useCallback(async (retryCount = 0, silent = false) => {
    const MAX_RETRIES = 3;
    const { currentPage: p, itemsPerPage: l, statusFilter: s, debouncedSearch: q } = queryParamsRef.current;
    const cacheKey = getContractsCacheKey(p, l, s, q);
    const cachedHit = getClientCache<{ contracts: any[], stats: any, totalCount?: number, totalPages?: number }>(cacheKey);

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
        lite: "true",
        full: "false",
        page: String(p),
        limit: String(l),
        t: String(Date.now()),
      });
      if (s && s !== "All") qs.set("status", s);
      if (q) qs.set("search", q);

      const res = await fetch(`/api/contracts?${qs.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Failed to fetch contracts data (${res.status})`);
      const json = await res.json();
      setData(json);
      setClientCache(cacheKey, json);
      setError(null);
      lastFetchRef.current = Date.now();
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      console.error(`Contracts fetch error (attempt ${retryCount + 1}):`, err);
      if (retryCount < MAX_RETRIES) {
        const delay = Math.min(1000 * Math.pow(2, retryCount), 4000);
        await new Promise((res) => setTimeout(res, delay));
        return fetchContracts(retryCount + 1, silent);
      }
      if (!silent && !hasExistingData) setError(err.message);
    } finally {
      setLoading(false);
      setIsFetching(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const st = new URLSearchParams(window.location.search).get("status");
      if (st && ["All", "Active", "Completed", "Draft", "Cancelled"].includes(st)) {
        setStatusFilter(st);
      }
    }
  }, []);

  useEffect(() => {
    fetchContracts(0, Boolean(getClientCache(getContractsCacheKey(currentPage, itemsPerPage, statusFilter, debouncedSearch))));
  }, [currentPage, itemsPerPage, statusFilter, debouncedSearch]);

  useEffect(() => {
    const refreshIfStale = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFetchRef.current > 2500) {
        invalidateClientCache("contracts");
        fetchContracts(0, true);
      }
    };

    const onVisibilityChange = () => refreshIfStale();
    const onFocus = () => refreshIfStale();

    const applyCrossTabUpdate = (payload: any) => {
      if (!payload?.contractId) return;
      handleBookingEmailSent(payload);
    };

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === HANDOVER_EMAIL_STORAGE_KEY && ev.newValue) {
        try {
          applyCrossTabUpdate(JSON.parse(ev.newValue));
        } catch {}
      }
    };

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        bc = new BroadcastChannel(HANDOVER_EMAIL_BROADCAST_CHANNEL);
        bc.onmessage = (ev) => applyCrossTabUpdate(ev.data);
      }
    } catch {}

    // Lightweight background sync every 15s while visible so actions by drivers on mobile phones reflect immediately
    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchContracts(0, true);
      }
    }, 15000);

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onStorage);
    return () => {
      window.clearInterval(pollInterval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onStorage);
      if (bc) bc.close();
      if (abortControllerRef.current) abortControllerRef.current.abort();
    };
  }, [fetchContracts, handleBookingEmailSent]);

  const handleDeleteConfirm = async () => {
    if (!contractToDelete) return;
    try {
      setIsDeleting(true);
      const res = await fetch(`/api/contracts/${contractToDelete._id}`, {
        method: "DELETE"
      });
      if (!res.ok) throw new Error("Failed to delete contract");

      if (data) {
        const newContracts = data.contracts.filter(
          (c: any) => c._id !== contractToDelete._id
        );
        setData({
          ...data,
          contracts: newContracts,
          totalCount: Math.max(0, (data.totalCount ?? newContracts.length) - 1)
        });
      }
      toast.success("Contract deleted successfully.");
      setIsDeleteDialogOpen(false);
      setContractToDelete(null);
      invalidateClientCache("contracts");
      fetchContracts(0, true);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete contract");
    } finally {
      setIsDeleting(false);
    }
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
              fetchContracts();
            }}
            className="mt-4 px-4 py-2 bg-brand text-white rounded-lg text-sm font-semibold hover:bg-brand-dark cursor-pointer transition-colors shadow-sm"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const contracts = data?.contracts || [];
  const stats = data?.stats || {
    activeContracts: 0,
    pendingSignatures: 0,
    completedThisMonth: 0,
    cancelled: 0,
  };

  const totalItems = data?.totalCount ?? contracts.length;
  const totalPages = Math.max(1, data?.totalPages ?? Math.ceil(totalItems / itemsPerPage));
  const paginatedContracts = contracts;

  const hasAnyContractsTotal =
    (stats.activeContracts + stats.pendingSignatures + stats.completedThisMonth + stats.cancelled) > 0 ||
    (data?.totalCount ?? 0) > 0 ||
    contracts.length > 0;
  const showZeroTotalState = !loading && !isFetching && !hasAnyContractsTotal && !searchQuery && !debouncedSearch && statusFilter === "All";

  const sparklineData = {
    active: [10, 15, 12, 18, 24, 22, 28],
    pending: [5, 4, 6, 3, 5, 2, 4],
    completed: [20, 25, 30, 28, 35, 40, 45],
    cancelled: [2, 1, 3, 1, 0, 1, 2],
  };

  return (
    <div className="space-y-6">
      {/* ===== Summary Header (Matches Clients Page) ===== */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 animate-fade-in-up">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-primary">Bookings &amp; Contracts</h1>
          <p className="text-xs sm:text-sm text-text-secondary mt-1">
            Manage rental agreements, handover deliveries, and vehicle returns.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Link
            href="/bookings/new"
            prefetch={false}
            className="w-full sm:w-auto flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark text-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl font-semibold text-sm shadow-md hover:shadow-lg transition-all cursor-pointer"
          >
            <Plus size={18} />
            <span>New Booking</span>
          </Link>
        </div>
      </div>

      {/* Stats Cards (Matches Clients Page Layout) */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
          {[1, 2, 3, 4].map((i) => (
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 animate-fade-in-up stagger-1">
          <div className="stagger-1">
            <StatCard 
              icon={FileText} 
              label="Active Contracts" 
              value={stats.activeContracts ?? 0} 
              change={8} 
              subtitle="vs last month"
              accentColor="#3B82F6" 
              sparkData={sparklineData.active}
              active={statusFilter === "Active"}
              onClick={() => {
                setStatusFilter((prev) => (prev === "Active" ? "All" : "Active"));
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="stagger-2">
            <StatCard 
              icon={FileSignature} 
              label="Pending Signatures" 
              value={stats.pendingSignatures ?? 0} 
              change={-2} 
              subtitle="vs last month"
              accentColor="#0EA5E9" 
              sparkData={sparklineData.pending}
              active={statusFilter === "Draft"}
              onClick={() => {
                setStatusFilter((prev) => (prev === "Draft" ? "All" : "Draft"));
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="stagger-3">
            <StatCard 
              icon={CheckCircle} 
              label="Completed This Month" 
              value={stats.completedThisMonth ?? 0} 
              change={15} 
              subtitle="vs last month"
              accentColor="#22C55E" 
              sparkData={sparklineData.completed}
              active={statusFilter === "Completed"}
              onClick={() => {
                setStatusFilter((prev) => (prev === "Completed" ? "All" : "Completed"));
                setCurrentPage(1);
              }}
            />
          </div>
          <div className="stagger-4">
            <StatCard 
              icon={XCircle} 
              label="Cancelled" 
              value={stats.cancelled ?? 0} 
              change={0} 
              subtitle="vs last month"
              accentColor="#EF4444" 
              sparkData={sparklineData.cancelled}
              active={statusFilter === "Cancelled"}
              onClick={() => {
                setStatusFilter((prev) => (prev === "Cancelled" ? "All" : "Cancelled"));
                setCurrentPage(1);
              }}
            />
          </div>
        </div>
      )}

      {/* ===== Main Content Area ===== */}
      {/* Loading Skeleton for Table */}
      {loading && (
        <div className="grid grid-cols-12 gap-6 animate-fade-in-up stagger-2">
          <div className="col-span-12">
            <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden animate-pulse">
              <div className="h-14 bg-gray-50/50 border-b border-border hidden sm:block"></div>
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between px-5 py-4 border-b border-border/50"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-gray-200 rounded-full shrink-0"></div>
                    <div className="space-y-2">
                      <div className="w-32 h-4 bg-gray-200 rounded-full"></div>
                      <div className="w-48 h-3 bg-gray-200 rounded-full"></div>
                    </div>
                  </div>
                  <div className="w-24 h-4 bg-gray-200 rounded-full hidden md:block"></div>
                  <div className="w-16 h-6 bg-gray-200 rounded-md"></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Empty State (Matches Clients Page) */}
      {showZeroTotalState && (
        <div className="flex flex-col items-center justify-center min-h-[50vh] bg-card rounded-2xl border border-dashed border-border">
          <div className="w-20 h-20 bg-gray-50/50 rounded-full flex items-center justify-center mb-6">
            <FileText size={32} className="text-text-muted" />
          </div>
          <h2 className="text-xl font-bold text-text-primary mb-2">
            No contracts found
          </h2>
          <p className="text-text-secondary mb-6 text-center max-w-sm">
            You haven't added any bookings yet. Create your first booking to get started.
          </p>
          <Link
            href="/bookings/new"
            className="flex items-center gap-2 bg-brand hover:bg-brand-dark text-white px-5 py-2.5 rounded-xl font-semibold text-sm shadow-sm transition-all cursor-pointer"
          >
            <Plus size={18} />
            <span>New Booking</span>
          </Link>
        </div>
      )}

      {/* Data Loaded */}
      {!loading && !showZeroTotalState && (
        <div className="grid grid-cols-12 gap-6 animate-fade-in-up stagger-2">
          {/* Contracts Table Area */}
          <div className="col-span-12 flex flex-col gap-6">
            
            {/* Toolbar (Matches Clients Page) */}
            <div className="relative z-20 bg-card rounded-xl sm:rounded-2xl border border-border p-3 sm:p-4 shadow-xs sm:shadow-sm flex flex-col sm:flex-row justify-between gap-3 sm:gap-4 card-hover">
              <div className="relative max-w-sm w-full">
                <input 
                  type="text" 
                  placeholder="Search contract no, customer, vehicle..." 
                  className="w-full text-xs sm:text-sm border border-border rounded-xl pl-9 sm:pl-10 pr-3.5 sm:pr-4 py-2 sm:py-2.5 bg-white text-text-secondary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand transition-all shadow-xs" 
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                />
                <Search size={15} className="absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
              </div>
              
              <div className="flex items-center gap-2 relative w-full sm:w-auto">
                <button 
                  type="button"
                  onClick={() => setIsStatusDropdownOpen(!isStatusDropdownOpen)}
                  className="text-xs sm:text-sm border border-border rounded-xl px-3 py-2 text-text-secondary hover:bg-gray-50 flex items-center justify-between sm:justify-start gap-2 font-medium transition-colors bg-white whitespace-nowrap shadow-xs cursor-pointer w-full sm:w-auto"
                >
                  <span className="flex items-center gap-2">
                    <Filter size={14} className="text-text-muted" /> 
                    {statusFilter === "All" ? "All Statuses" : statusFilter}
                  </span>
                  <ChevronDown size={14} className="text-text-muted ml-1" />
                </button>
                {isStatusDropdownOpen && (
                  <div className="absolute top-full mt-2 right-0 w-44 bg-white border border-border rounded-xl shadow-lg z-50 py-1 overflow-hidden">
                    {[
                      { label: "All Statuses", val: "All", dot: "bg-gray-400" },
                      { label: "Active", val: "Active", dot: "bg-blue-500" },
                      { label: "Completed", val: "Completed", dot: "bg-emerald-500" },
                      { label: "Draft", val: "Draft", dot: "bg-blue-500" },
                      { label: "Cancelled", val: "Cancelled", dot: "bg-red-500" }
                    ].map((item) => (
                      <button
                        key={item.val}
                        type="button"
                        onClick={() => {
                          setStatusFilter(item.val);
                          setIsStatusDropdownOpen(false);
                          setCurrentPage(1);
                        }}
                        className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm hover:bg-gray-50 transition-colors cursor-pointer flex items-center gap-2 ${statusFilter === item.val ? "text-brand font-semibold bg-brand/5" : "text-text-secondary"}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${item.dot} shrink-0`} />
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Table (Matches Clients Page Table Style & Hover) */}
            <div className={`bg-card rounded-xl sm:rounded-2xl border border-border shadow-xs sm:shadow-sm overflow-hidden card-hover transition-opacity ${isFetching ? "opacity-65" : ""}`}>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] sm:text-xs md:text-sm">
                  <thead>
                    <tr className="border-b border-border bg-gray-50/75 text-[9.5px] sm:text-[11px] md:text-xs text-text-muted font-semibold uppercase tracking-wider">
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                        Contract
                      </th>
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4 min-w-[150px] sm:min-w-[220px]">
                        Customer / Driver
                      </th>
                      <th className="text-left py-2 sm:py-2.5 px-2.5 sm:px-4">
                        Vehicle
                      </th>
                      <th className="text-left py-2 sm:py-2.5 px-2 sm:px-4 whitespace-nowrap">
                        Period
                      </th>
                      <th className="text-left py-2 sm:py-2.5 px-2 whitespace-nowrap w-[96px] sm:w-[120px]">
                        Status
                      </th>
                      <th className="text-right py-2 sm:py-2.5 px-2.5 sm:px-4 whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {paginatedContracts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12 px-5 text-center">
                          <div className="flex flex-col items-center justify-center">
                            <FileText size={32} className="text-gray-300 mb-4" />
                            <h2 className="text-base sm:text-lg font-bold text-gray-900 mb-1.5">No contracts found</h2>
                            <p className="text-gray-500 text-xs sm:text-sm mb-4">No contracts match your search criteria.</p>
                            <button
                              type="button"
                              onClick={() => { setSearchQuery(""); setStatusFilter("All"); setCurrentPage(1); }}
                              className="px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-brand border border-brand/20 rounded-lg hover:bg-brand/5 transition-colors cursor-pointer"
                            >
                              Clear Search
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedContracts.map((contract: any, idx: number) => {
                        const cPaymentStatus = contract.status === "Active" || contract.status === "Completed" ? "Paid" : "Pending";
                        const cCarStatus = contract.deliveryStatus || (contract.status === "Completed" ? "Returned" : contract.status === "Draft" ? "Pending" : "Delivered");

                        const clientId = typeof contract.clientId === "object" && contract.clientId !== null
                          ? (contract.clientId._id || contract.clientId.id)
                          : contract.clientId;
                        const unitId = typeof contract.unitId === "object" && contract.unitId !== null
                          ? (contract.unitId._id || contract.unitId.id)
                          : contract.unitId;

                        return (
                          <tr 
                            key={contract._id} 
                            className="bg-white hover:bg-gray-50/75 transition-colors"
                          >
                            {/* Contract Column */}
                            <td className="py-2 sm:py-2.5 px-2.5 sm:px-4">
                              {contract.contractNumber ? (
                                <span className="font-bold text-text-primary text-[11px] sm:text-xs md:text-sm tabular-nums">
                                  #{contract.contractNumber}
                                </span>
                              ) : (
                                <span 
                                  className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200/80 shadow-2xs whitespace-nowrap"
                                  title="Unconfirmed Contract: Contract number will be assigned upon Handover confirmation"
                                >
                                  <Clock size={10} className="text-blue-600 animate-pulse shrink-0" />
                                  <span>Pending</span>
                                </span>
                              )}
                            </td>

                            {/* Customer / Driver Column (Shows full customer name & driver name) */}
                            <td className="py-2 sm:py-2.5 px-2.5 sm:px-4 min-w-[150px] sm:min-w-[220px]">
                              <div className="flex items-center gap-2 sm:gap-2.5">
                                {clientId ? (
                                  <Link
                                    href={`/clients/${clientId}`}
                                    prefetch={false}
                                    title={`View client details: ${contract.customer}`}
                                    className={`w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-[10px] sm:text-xs shrink-0 shadow-xs hover:ring-2 hover:ring-red-500/70 transition-all cursor-pointer ${getAvatarColor(contract.customer, contract._id || idx)}`}
                                  >
                                    {getInitials(contract.customer)}
                                  </Link>
                                ) : (
                                  <div className={`w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-bold text-[10px] sm:text-xs shrink-0 shadow-xs ${getAvatarColor(contract.customer, contract._id || idx)}`}>
                                    {getInitials(contract.customer)}
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  {clientId ? (
                                    <Link
                                      href={`/clients/${clientId}`}
                                      prefetch={false}
                                      className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm block break-words leading-tight hover:text-red-600 hover:underline transition-colors cursor-pointer"
                                      title={`View client details: ${contract.customer}`}
                                    >
                                      {contract.customer}
                                    </Link>
                                  ) : (
                                    <span 
                                      className="font-semibold text-text-primary text-[11px] sm:text-xs md:text-sm block break-words leading-tight"
                                      title={contract.customer}
                                    >
                                      {contract.customer}
                                    </span>
                                  )}
                                  {(() => {
                                    const hasDelivery = contract.deliveryDriver && contract.deliveryDriver !== "None";
                                    const hasReturn = contract.returnDriver && contract.returnDriver !== "None";
                                    let driverDisplay = "Self-drive";

                                    if (contract.contractType === "Personalized" || contract.deliveryDriver === "Personal Use") {
                                      driverDisplay = "Personal Use (شخصي)";
                                    } else if (hasDelivery && hasReturn) {
                                      driverDisplay = contract.deliveryDriver === contract.returnDriver 
                                        ? contract.deliveryDriver 
                                        : `${contract.deliveryDriver} / ${contract.returnDriver}`;
                                    } else if (hasDelivery) {
                                      driverDisplay = contract.deliveryDriver;
                                    } else if (hasReturn) {
                                      driverDisplay = contract.returnDriver;
                                    } else if (contract.driver && contract.driver !== "None") {
                                      driverDisplay = contract.driver;
                                    }

                                    return (
                                      <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5 break-words leading-tight" title={`Driver: ${driverDisplay}`}>
                                        {driverDisplay}
                                      </p>
                                    );
                                  })()}
                                </div>
                              </div>
                            </td>

                            {/* Vehicle Column */}
                            <td className="py-2 sm:py-2.5 px-2.5 sm:px-4">
                              {unitId ? (
                                <Link
                                  href={`/units/${unitId}`}
                                  prefetch={false}
                                  className="group block cursor-pointer"
                                  title={`View vehicle details: ${contract.vehicle}`}
                                >
                                  <span className="font-medium text-text-primary group-hover:text-red-600 group-hover:underline text-[11px] sm:text-xs md:text-sm line-clamp-1 transition-colors">
                                    {contract.vehicle}
                                  </span>
                                  {contract.vehiclePlate && (
                                    <p className="text-[9.5px] sm:text-[11px] text-text-muted group-hover:text-red-500 mt-0.5 transition-colors">
                                      {contract.vehiclePlate}
                                    </p>
                                  )}
                                </Link>
                              ) : (
                                <div>
                                  <span className="font-medium text-text-primary text-[11px] sm:text-xs md:text-sm line-clamp-1" title={contract.vehicle}>
                                    {contract.vehicle}
                                  </span>
                                  {contract.vehiclePlate && (
                                    <p className="text-[9.5px] sm:text-[11px] text-text-muted mt-0.5">
                                      {contract.vehiclePlate}
                                    </p>
                                  )}
                                </div>
                              )}
                            </td>

                            {/* Period Column */}
                            <td className="py-2 sm:py-2.5 px-2 sm:px-4 whitespace-nowrap">
                              <div className="text-[10px] sm:text-xs leading-tight">
                                <span className="font-medium text-text-secondary flex items-center gap-1">
                                  <Calendar size={11} className="text-text-muted shrink-0 hidden sm:inline" />
                                  {contract.startDate}
                                </span>
                                <span className="text-text-muted text-[9px] sm:text-[10.5px] block sm:inline sm:ml-1">
                                  to {contract.endDate}
                                </span>
                              </div>
                            </td>

                            {/* Status Column */}
                            <td className="py-2 sm:py-2.5 px-2 whitespace-nowrap w-[96px] sm:w-[120px]">
                              {(() => {
                                const isContractHandedOver = Boolean(
                                  contract.deliveryStatus === "Delivered" ||
                                  contract.deliveryStatus === "Returned" ||
                                  contract.status === "Completed" ||
                                  Boolean(contract.deliveredAt) ||
                                  Boolean(contract.handoverCompletedAt)
                                );
                                const canUsePostHandoverStatuses = isContractHandedOver || isPersonalizedContract(contract);
                                const effectiveSelectStatus =
                                  canUsePostHandoverStatuses && contract.status === "Draft"
                                    ? (contract.deliveryStatus === "Returned" ? "Completed" : "Active")
                                    : !canUsePostHandoverStatuses && (contract.status === "Active" || contract.status === "Completed")
                                    ? "Draft"
                                    : contract.status;

                                return (
                              <div className="flex flex-col gap-0.5 sm:gap-1 w-[92px] sm:w-[116px] max-w-[116px]" onClick={(e) => e.stopPropagation()}>
                                <select
                                  value={effectiveSelectStatus}
                                  onChange={async (e) => {
                                    const newStatus = e.target.value;
                                    if (newStatus === "Draft" && canUsePostHandoverStatuses) {
                                      toast.error("Cannot change a handed-over contract back to Draft. (لا يمكن إرجاع العقد المسلم إلى مسودة)");
                                      return;
                                    }
                                    if (!canUsePostHandoverStatuses && newStatus !== "Draft" && newStatus !== "Cancelled") {
                                      toast.error("Pending contracts can only be changed to Cancelled until vehicle handover is completed. (في حالة الانتظار يمكن تغيير الحالة إلى ملغي فقط حتى يتم التسليم)");
                                      return;
                                    }
                                    if (newStatus === "Active") {
                                      if (!isShopContract(contract) && contract.deliveryStatus !== "Delivered") {
                                        toast.error("This order is assigned to a driver. The driver must confirm vehicle handover in their dashboard to activate the contract.");
                                        return;
                                      }
                                      const dubaiTodayISO = getBusinessTodayISO();
                                      const rawStart = contract.rawStartDate || contract.startDate;
                                      const contractStartISO = formatDateToInput(rawStart);

                                      if (contractStartISO > dubaiTodayISO) {
                                        const formattedDate = formatDateWords(rawStart);
                                        toast.error(`Cannot activate contract before start date (${formattedDate}).`);
                                        return;
                                      }
                                    }
                                    try {
                                      const now = new Date();
                                      const currentFormattedTime = getBusinessTimeFormatted(now);
                                      const payload: any = { status: newStatus };
                                      if (newStatus === "Completed") {
                                        payload.deliveryStatus = "Returned";
                                        payload.returnedAt = now.toISOString();
                                        if (isPersonalizedContract(contract)) {
                                          payload.checkinTime = contract.checkinTime || currentFormattedTime;
                                        }
                                      }
                                      const res = await fetch(`/api/contracts/${contract._id}`, {
                                        method: "PUT",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify(payload)
                                      });
                                      if (!res.ok) {
                                        const errJson = await res.json().catch(() => null);
                                        throw new Error(errJson?.error || "Failed to update status");
                                      }
                                      toast.success(`Status updated to ${newStatus}`);
                                      invalidateClientCache("contracts");
                                      fetchContracts(0, true);
                                    } catch (err: any) {
                                      toast.error(err.message || "Failed to update status");
                                    }
                                  }}
                                  className={`text-[9.5px] sm:text-[11px] font-semibold px-1 sm:px-2 py-0.5 rounded border focus:outline-none focus:ring-1 cursor-pointer shadow-2xs transition-colors w-full ${getStatusClasses(effectiveSelectStatus)}`}
                                >
                                  {!canUsePostHandoverStatuses && (
                                    <option value="Draft" className="bg-white text-gray-900">Draft</option>
                                  )}
                                  {canUsePostHandoverStatuses && (
                                    <>
                                      <option value="Active" className="bg-white text-gray-900">Active</option>
                                      <option value="Completed" className="bg-white text-gray-900">Completed</option>
                                    </>
                                  )}
                                  <option value="Cancelled" className="bg-white text-gray-900">Cancelled</option>
                                </select>
                                <div className="flex items-center gap-1 text-[8px] sm:text-[9px] font-semibold whitespace-nowrap">
                                  <span className={`px-1 py-0.2 rounded border leading-tight ${getPaymentBadge(cPaymentStatus)}`}>
                                    Pay: {cPaymentStatus}
                                  </span>
                                  <span className={`px-1 py-0.2 rounded border leading-tight ${getCarStatusBadge(cCarStatus)}`}>
                                    Car: {cCarStatus}
                                  </span>
                                </div>
                              </div>
                                );
                              })()}
                            </td>

                            {/* Actions Column (Matches Clients Page) */}
                            <td className="py-2 sm:py-2.5 px-2 sm:px-4">
                              <div className="flex items-center justify-end gap-1 sm:gap-1.5 transition-opacity">
                                {(!isPersonalizedContract(contract) && contract.deliveryStatus !== "Delivered" && contract.status !== "Completed" && contract.status !== "Cancelled") && (() => {
                                  const isShop = isShopContract(contract);
                                  const dubaiTodayISO = getBusinessTodayISO();
                                  const rawStart = contract.rawStartDate || contract.startDate;
                                  const contractStartISO = formatDateToInput(rawStart);
                                  const isFuture = Boolean(contractStartISO && contractStartISO > dubaiTodayISO);
                                  const formattedStart = formatDateWords(rawStart);

                                  // 1. Shop Contract: Handover in showroom
                                  if (isShop) {
                                    return (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleOpenHandoverPage(contract);
                                        }}
                                        onMouseEnter={() => {
                                          try {
                                            router.prefetch(`/bookings/handover?contractId=${contract._id}`);
                                          } catch {}
                                        }}
                                        title={
                                          isFuture
                                            ? `Scheduled for ${formattedStart} — Showroom Handover can be activated on start date`
                                            : "Confirm Showroom Vehicle Handover & Activate Contract (تأكيد تسليم السيارة في المعرض وتوليد العقد)"
                                        }
                                        className={`px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-semibold flex items-center gap-1 transition-all shadow-xs cursor-pointer ${
                                          isFuture
                                            ? "bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300"
                                            : "bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95"
                                        }`}
                                      >
                                        <CheckCircle2 size={11} className={isFuture ? "text-blue-600" : "text-white"} />
                                        <span className="hidden sm:inline">
                                          {isFuture ? `Starts ${formattedStart}` : "Hand Over"}
                                        </span>
                                      </button>
                                    );
                                  }

                                  // 2. Driver Delivery Contract: Dispatch to driver
                                  const isAlreadyDispatched = Boolean(contract.isDispatched || contract.contractNumber);

                                  if (!isAlreadyDispatched) {
                                    return (
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDispatchContract(contract);
                                        }}
                                        disabled={dispatchingContractId === contract._id}
                                        title="Confirm & Dispatch to Driver (إرسال الطلب للسائق)"
                                        className="px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-md sm:rounded-lg text-[10px] sm:text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer bg-brand hover:bg-brand-dark text-white active:scale-95"
                                      >
                                        {dispatchingContractId === contract._id ? (
                                          <Loader2 size={10} className="animate-spin" />
                                        ) : (
                                          <Send size={10} />
                                        )}
                                        <span className="hidden sm:inline">Dispatch</span>
                                      </button>
                                    );
                                  } else {
                                    return (
                                      <span 
                                        className="px-1.5 py-0.5 rounded-md text-[9.5px] sm:text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1"
                                        title="Dispatched to Driver — Waiting for driver delivery handover"
                                      >
                                        <CheckCircle2 size={10} className="text-emerald-600 shrink-0" />
                                        <span className="hidden sm:inline">Dispatched</span>
                                      </span>
                                    );
                                  }
                                })()}

                                {/* Remote Sign & Pay Link button for Draft / Pending contracts */}
                                {!isPersonalizedContract(contract) &&
                                  contract.status !== "Completed" &&
                                  contract.status !== "Cancelled" &&
                                  contract.deliveryStatus !== "Delivered" && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleCopyRemoteSignLink(contract);
                                      }}
                                      disabled={signingLinkContractId === contract._id}
                                      title={
                                        contract.remoteSignedAt
                                          ? "Remotely Signed — Click to copy Remote Sign & Pay Link"
                                          : "Copy Remote Sign & Pay Link for Customer (نسخ رابط التوقيع والدفع عن بُعد)"
                                      }
                                      className={`p-1 sm:p-1.5 rounded-md sm:rounded-lg border transition-colors cursor-pointer ${
                                        contract.remoteSignedAt
                                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                          : "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
                                      }`}
                                    >
                                      {signingLinkContractId === contract._id ? (
                                        <Loader2 size={12} className="animate-spin" />
                                      ) : (
                                        <Link2 size={12} />
                                      )}
                                    </button>
                                  )}

                                <button 
                                  type="button"
                                  className="p-1 sm:p-1.5 text-text-muted hover:text-brand hover:bg-brand/10 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center" 
                                  title="View Contract Details & Documentation (عرض تفاصيل العقد وتوثيق الأضرار والدفع)" 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedContractForDetails(contract);
                                  }}
                                >
                                  <Eye size={14} />
                                </button>

                                <Link 
                                  href={`/bookings/edit?contractId=${contract._id}`}
                                  prefetch={false}
                                  className="p-1 sm:p-1.5 text-text-muted hover:text-brand hover:bg-brand/10 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center" 
                                  title="Edit Contract" 
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Edit size={14} />
                                </Link>
                                {contract.status === "Active" && (contract.deliveryStatus === "Delivered" || isPersonalizedContract(contract)) && (
                                  <Link 
                                    href={`/bookings/return?contractId=${contract._id}`}
                                    prefetch={false}
                                    className="p-1 sm:p-1.5 text-text-muted hover:text-brand hover:bg-brand/10 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center" 
                                    title="Return Vehicle (إرجاع السيارة)" 
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <ArrowLeftRight size={14} />
                                  </Link>
                                )}
                                {Boolean(contract.deliveryStatus === "Delivered" || contract.status === "Completed") && (
                                  <>
                                    <button 
                                      className="p-1 sm:p-1.5 text-text-muted hover:text-brand hover:bg-brand/10 rounded-md sm:rounded-lg transition-colors cursor-pointer" 
                                      title="Print Contract PDF" 
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        window.open(`/bookings/${contract._id}/print`, '_blank');
                                      }}
                                    >
                                      <Download size={14} />
                                    </button>
                                    <Link
                                      href={`/bookings/${contract._id}/tolls`}
                                      prefetch={false}
                                      onClick={(e) => e.stopPropagation()}
                                      className="p-1 sm:p-1.5 text-text-muted hover:text-blue-600 hover:bg-blue-50 rounded-md sm:rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
                                      title="Contract Tolls & Traffic Fines Statement"
                                    >
                                      <ShieldAlert size={14} />
                                    </Link>
                                  </>
                                )}
                                <HandoverGmailButton
                                  contract={contract}
                                  variant="icon"
                                  isDriver={false}
                                  onSent={handleBookingEmailSent}
                                />
                                <div className="w-px h-3.5 sm:h-4 bg-border mx-0.5" />
                                <button 
                                  className="p-1 sm:p-1.5 text-text-muted hover:text-red-600 hover:bg-red-50 rounded-md sm:rounded-lg transition-colors cursor-pointer" 
                                  title="Delete Contract" 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setContractToDelete(contract);
                                    setIsDeleteDialogOpen(true);
                                  }}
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
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal (Matches Clients Page UI/UX) */}
      {isDeleteDialogOpen && contractToDelete && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in">
          <div className="bg-card w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden border border-border p-8 text-center bg-white transform transition-all scale-100">
            <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-5 border border-red-100">
              <AlertCircle size={28} className="text-red-500" />
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-2">
              Delete Contract
            </h3>
            <p className="text-sm text-gray-500 mb-8 leading-relaxed">
              Are you sure you want to delete contract{" "}
              <strong className="text-gray-900 font-bold">#{contractToDelete.id || contractToDelete._id?.substring(0, 8)}</strong>
              {contractToDelete.customer && (
                <> for client <strong className="text-gray-900 font-bold">{contractToDelete.customer}</strong></>
              )}
              {contractToDelete.vehicle && (
                <> ({contractToDelete.vehicle})</>
              )}
              ? This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => {
                  setIsDeleteDialogOpen(false);
                  setContractToDelete(null);
                }}
                disabled={isDeleting}
                className="px-5 py-2.5 text-sm font-semibold text-gray-600 border border-gray-200 rounded-xl hover:bg-gray-50 hover:text-gray-900 cursor-pointer transition-colors w-full bg-white shadow-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-red-500 hover:bg-red-600 rounded-xl cursor-pointer transition-colors flex items-center justify-center gap-2 w-full disabled:opacity-50 shadow-sm shadow-red-500/20"
              >
                {isDeleting ? (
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



      {selectedContractForDetails && (
        <ContractDetailsModal
          isOpen={Boolean(selectedContractForDetails)}
          onClose={() => setSelectedContractForDetails(null)}
          contract={selectedContractForDetails}
          onEdit={() => {
            invalidateClientCache("contracts");
            fetchContracts(0, true);
          }}
        />
      )}



    </div>
  );
}
