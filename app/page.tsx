"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck,
  AlertTriangle,
  Users,
  CheckCircle,
  FileText,
  DollarSign,
  Plus,
  BarChart3,
  Clock,
  Trophy,
  Zap,
  ArrowRight,
  ArrowLeft,
  CalendarClock,
  Wrench,
  AlertCircle,
  Wallet,
  CircleDot,
  Bell,
  Loader2,
  TrendingUp,
  ShieldAlert,
  Ban,
} from "lucide-react";
import LineChartComponent from "@/components/charts/LineChart";
import BarChartComponent from "@/components/charts/BarChart";
import DonutChart from "@/components/charts/DonutChart";
import StatCard from "@/components/ui/StatCard";
import {
  sparklineData,
  notificationsData,
} from "@/data/mock";
import CreateContractModal from "@/components/modals/CreateContractModal";
import CreateUnitModal from "@/components/modals/CreateUnitModal";
import { ExecutiveCarIcon } from "@/components/icons/ExecutiveCarIcon";
import {
  RtaLogoIcon,
  SalikLogoIcon,
  DarbLogoIcon,
  DubaiPoliceLogoIcon,
} from "@/components/icons/UaeAuthorityIcons";
import { getClientCache, setClientCache, invalidateClientCache } from "@/lib/client-cache";

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getFormattedDate() {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getActivityMeta(type: string) {
  switch (type) {
    case "booking":
      return { Icon: FileText, iconBg: "bg-blue-50", iconColor: "text-blue-600", badge: "Booking", badgeBg: "bg-blue-50 text-blue-700" };
    case "client":
      return { Icon: CheckCircle, iconBg: "bg-green-50", iconColor: "text-success", badge: "Client", badgeBg: "bg-green-50 text-green-700" };
    case "maintenance":
      return { Icon: ExecutiveCarIcon, iconBg: "bg-blue-50", iconColor: "text-blue-500", badge: "Vehicle", badgeBg: "bg-blue-50 text-blue-700" };
    case "payment":
      return { Icon: AlertTriangle, iconBg: "bg-red-50", iconColor: "text-brand", badge: "Alert", badgeBg: "bg-red-50 text-red-700" };
    default:
      return { Icon: FileText, iconBg: "bg-gray-50", iconColor: "text-gray-600", badge: "Other", badgeBg: "bg-gray-50 text-gray-700" };
  }
}

// Default empty state
const emptyStats = {
  totalRevenue: "AED 0",
  activeRentals: "0",
  totalCustomers: "0",
  totalDrivers: "0",
  totalVehicles: "0",
  availableVehicles: "0",
  rentedVehicles: "0",
  vehiclesInMaintenance: "0",
  completedRentals: "0",
  overdueRentals: "0",
  changes: {
    revenue: 0,
    rentals: 0,
    customers: 0,
    vehicles: 0,
  }
};

export default function Dashboard() {
  const currentYear = new Date().getFullYear();
  const [rentalsYear, setRentalsYear] = useState(currentYear);
  const [revenueYear, setRevenueYear] = useState(currentYear);
  const [commandTab, setCommandTab] = useState<"attention" | "dispatch" | "fleet">("attention");
  const cachedData = typeof window !== "undefined" ? getClientCache<any>(`dashboard_${currentYear}_${currentYear}`) : null;
  const [data, setData] = useState<any>(cachedData);
  const [loading, setLoading] = useState(!cachedData);
  const [error, setError] = useState<string | null>(null);
  const [isContractModalOpen, setIsContractModalOpen] = useState(false);
  const [isUnitModalOpen, setIsUnitModalOpen] = useState(false);
  const [isChartUpdating, setIsChartUpdating] = useState(false);

  const fetchDashboardData = async (year: number, revYr: number = revenueYear, isInitial = false, retryCount = 0) => {
    const MAX_RETRIES = 3;
    const cacheKey = `dashboard_${year}_${revYr}`;
    const hasCache = Boolean(getClientCache(cacheKey));
    if (isInitial) {
      if (!hasCache && !data) setLoading(true);
    } else {
      setIsChartUpdating(true);
    }

    try {
      const res = await fetch(`/api/dashboard?year=${year}&revYear=${revYr}`, { cache: 'no-store' });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        const detail = errBody?.message || errBody?.error;
        throw new Error(detail ? `Failed to fetch dashboard data (${res.status}): ${detail}` : `Failed to fetch dashboard data (${res.status})`);
      }
      const json = await res.json();
      if (!json?.stats) {
        throw new Error("Invalid dashboard response payload");
      }
      setData(json);
      setClientCache(cacheKey, json);
      setError(null);
    } catch (err: any) {
      console.error(`Dashboard fetch error (attempt ${retryCount + 1}):`, err);
      if (retryCount < MAX_RETRIES) {
        const delay = Math.min(1000 * Math.pow(2, retryCount), 4000);
        await new Promise(res => setTimeout(res, delay));
        return fetchDashboardData(year, revYr, isInitial, retryCount + 1);
      }
      if (!data) setError(err.message);
    } finally {
      setLoading(false);
      setIsChartUpdating(false);
    }
  };

  useEffect(() => {
    fetchDashboardData(rentalsYear, revenueYear, true);
  }, []);

  const handleYearChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const year = parseInt(e.target.value, 10);
    setRentalsYear(year);
    fetchDashboardData(year, revenueYear, false);
  };

  const handleRevenueYearChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const year = parseInt(e.target.value, 10);
    setRevenueYear(year);
    fetchDashboardData(rentalsYear, year, false);
  };

  const stats = data?.stats || emptyStats;
  const rentalsPerMonthData = data?.rentalsPerMonthData || [];
  const revenueChartData = data?.revenueData || [];
  const vehicleAvailabilityData = data?.vehicleAvailabilityData || [
    { name: "Available", value: 0, color: "#22C55E" },
    { name: "Rented", value: 0, color: "#3B82F6" },
    { name: "Reserved", value: 0, color: "#0EA5E9" },
    { name: "Maintenance", value: 0, color: "#E53935" },
  ];
  const recentActivity = data?.recentActivity || [];
  const upcomingReturns = data?.upcomingReturns || [];

  // Computed summary metrics for Rentals per Month & Revenue History headers
  const totalYearRentals = rentalsPerMonthData.reduce((acc: number, d: any) => acc + Number(d.rentals || 0), 0);
  const peakRentalMonth = rentalsPerMonthData.reduce(
    (best: any, d: any) => (Number(d.rentals || 0) > Number(best.rentals || 0) ? d : best),
    { month: "—", rentals: 0 }
  );
  const activeRentalMonths = rentalsPerMonthData.filter((d: any) => Number(d.rentals || 0) > 0).length;
  const avgMonthlyRentals = activeRentalMonths > 0 ? (totalYearRentals / activeRentalMonths).toFixed(1) : "0";

  const totalYearRevenue = revenueChartData.reduce((acc: number, d: any) => acc + Number(d.revenue || 0), 0);
  const peakRevenueMonth = revenueChartData.reduce(
    (best: any, d: any) => (Number(d.revenue || 0) > Number(best.revenue || 0) ? d : best),
    { month: "—", revenue: 0 }
  );
  const activeRevMonths = revenueChartData.filter((d: any) => Number(d.revenue || 0) > 0).length;
  const avgMonthlyRevenue = activeRevMonths > 0 ? Math.round(totalYearRevenue / activeRevMonths) : 0;

  const secondaryStats = [
    { label: "Available Cars", value: stats.availableVehicles, color: "#22C55E", icon: ExecutiveCarIcon, href: "/units?status=Available" },
    { label: "Rented Cars", value: stats.rentedVehicles, color: "#3B82F6", icon: ExecutiveCarIcon, href: "/units?status=Rented" },
    { label: "Cars in Maintenance", value: stats.vehiclesInMaintenance, color: "#E53935", icon: Wrench, href: "/units?status=Maintenance" },
    { label: "Completed Contracts", value: stats.completedRentals, color: "#10B981", icon: CheckCircle, href: "/bookings?status=Completed" },
    { label: "Overdue Contracts", value: stats.overdueRentals, color: "#E53935", icon: AlertCircle, href: "/bookings" },
    { label: "Total Vehicles", value: stats.totalVehicles, color: "#8B5CF6", icon: ExecutiveCarIcon, href: "/units" },
  ];

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        {/* Header Skeleton */}
        <div className="flex justify-between items-end mb-6">
          <div className="space-y-2">
            <div className="h-8 w-48 bg-gray-200 rounded-lg"></div>
            <div className="h-4 w-64 bg-gray-200 rounded-lg"></div>
          </div>
          <div className="h-10 w-32 bg-gray-200 rounded-xl"></div>
        </div>
        
        {/* Primary Stats Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-card border border-border rounded-2xl h-[130px] p-5">
              <div className="flex justify-between">
                <div className="w-11 h-11 bg-gray-200 rounded-xl mb-3"></div>
                <div className="w-16 h-8 bg-gray-100 rounded-md"></div>
              </div>
              <div className="w-24 h-4 bg-gray-200 rounded-md mb-2"></div>
              <div className="w-16 h-8 bg-gray-200 rounded-md"></div>
            </div>
          ))}
        </div>

        {/* Secondary Stats Skeleton */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="bg-card border border-border rounded-xl h-[60px] p-3 flex items-center gap-3">
              <div className="w-8 h-8 bg-gray-200 rounded-lg shrink-0"></div>
              <div className="space-y-2 flex-1">
                <div className="h-2 w-full bg-gray-200 rounded-md"></div>
                <div className="h-3 w-1/2 bg-gray-200 rounded-md"></div>
              </div>
            </div>
          ))}
        </div>

        {/* Charts Skeleton */}
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-8 bg-card rounded-2xl border border-border h-[350px]"></div>
          <div className="col-span-12 lg:col-span-4 bg-card rounded-2xl border border-border h-[350px]"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="bg-card rounded-2xl border border-red-200 p-8 text-center max-w-md">
          <AlertCircle size={40} className="text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-bold text-text-primary mb-2">Connection Error</h2>
          <p className="text-sm text-text-secondary mb-4">
            Could not load dashboard data. Make sure your MongoDB is connected.
          </p>
          <p className="text-xs text-text-muted bg-red-50 p-3 rounded-lg font-mono">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-brand text-white rounded-xl text-sm font-semibold hover:bg-brand-dark transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ===== Welcome Header ===== */}
      <div className="animate-fade-in-up">
        <div className="bg-card rounded-2xl border border-border p-4 sm:p-6 relative overflow-hidden">
          {/* Decorative gradient blob */}
          <div className="absolute top-0 right-0 w-72 h-72 bg-gradient-to-bl from-brand/5 via-blue-500/3 to-transparent rounded-full -translate-y-32 translate-x-20 pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-40 h-40 bg-gradient-to-tr from-blue-500/5 to-transparent rounded-full translate-y-16 -translate-x-8 pointer-events-none" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-text-primary mb-1">
                {getGreeting()}, Admin 👋
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary">
                {getFormattedDate()} • Here's your fleet overview
              </p>
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <Link
                href="/bookings/new"
                className="flex items-center justify-center gap-2 bg-brand hover:bg-brand-dark text-white px-4 py-2.5 rounded-xl font-semibold text-sm shadow-sm hover:shadow transition-all cursor-pointer w-full sm:w-auto"
              >
                <Plus size={18} />
                <span>New Contract</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* ===== Primary Stats ===== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="stagger-1">
          <StatCard icon={DollarSign} label="Revenue (This Month)" value={stats.totalRevenue} change={stats.changes?.revenue} subtitle="vs last month" accentColor="#22C55E" sparkData={sparklineData.revenue} href="/finance" />
        </div>
        <div className="stagger-2">
          <StatCard icon={CalendarCheck} label="Active Contracts" value={stats.activeRentals} change={stats.changes?.rentals} subtitle="vs last month" accentColor="#3B82F6" sparkData={sparklineData.rentals} href="/bookings?status=Active" />
        </div>
        <div className="stagger-3">
          <StatCard icon={Users} label="Total Customers" value={stats.totalCustomers} change={stats.changes?.customers} subtitle="vs last month" accentColor="#8B5CF6" sparkData={sparklineData.customers} href="/clients" />
        </div>
        <div className="stagger-4">
          <StatCard icon={ExecutiveCarIcon} label="Total Fleet" value={stats.totalVehicles} change={stats.changes?.vehicles} subtitle="vs last month" accentColor="#2563EB" sparkData={sparklineData.vehicles} href="/units" />
        </div>
      </div>

      {/* ===== Secondary Stats ===== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 animate-fade-in-up stagger-5">
        {secondaryStats.map((stat) => {
          const IconComp = stat.icon;
          return (
            <Link key={stat.label} href={stat.href} className="bg-card border border-border rounded-xl p-3.5 card-hover group block hover:border-gray-300 transition-colors cursor-pointer">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: `${stat.color}12` }}
                >
                  <IconComp size={15} style={{ color: stat.color }} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-text-muted leading-tight truncate group-hover:text-text-primary transition-colors">{stat.label}</p>
                  <p className="text-base font-bold" style={{ color: stat.color }}>{stat.value}</p>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {/* ===== Clean Operations & UAE Finance Command Row ===== */}
      <div className="grid grid-cols-12 gap-5 animate-fade-in-up stagger-5">
        {/* Left: Unified Operations Center (Tabbed, spacious, zero clutter) */}
        <div className="col-span-12 xl:col-span-7 bg-card border border-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            {/* Card Header + Inline Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/70">
              <div>
                <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                  <span>Operations Center</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    {data?.commandCenter?.fleetUtilisationPct || 0}% utilised
                  </span>
                </h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Collected today:{" "}
                  <strong className="text-text-primary font-semibold">
                    AED {Number(data?.commandCenter?.todayCollections?.total || 0).toLocaleString()}
                  </strong>
                  {" · "}
                  {(data?.commandCenter?.todayPickups?.length || 0)} pickup(s),{" "}
                  {(data?.commandCenter?.todayReturns?.length || 0)} return(s)
                </p>
              </div>

              <div className="inline-flex p-1 bg-surface rounded-xl border border-border/60 w-fit">
                {[
                  {
                    id: "attention" as const,
                    label: "Attention",
                    count: data?.commandCenter?.needsAttention?.length || 0,
                  },
                  {
                    id: "dispatch" as const,
                    label: "Today",
                    count:
                      (data?.commandCenter?.todayPickups?.length || 0) +
                      (data?.commandCenter?.todayReturns?.length || 0),
                  },
                  {
                    id: "fleet" as const,
                    label: "Idle & Due",
                    count:
                      (data?.commandCenter?.idleVehicles?.length || 0) +
                      (data?.commandCenter?.agedDebtors?.length || 0),
                  },
                ].map((tab) => {
                  const active = commandTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCommandTab(tab.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? "bg-white text-text-primary shadow-xs"
                          : "text-text-secondary hover:text-text-primary"
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count > 0 && (
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                            tab.id === "attention"
                              ? "bg-red-50 text-red-600"
                              : active
                              ? "bg-blue-50 text-blue-700"
                              : "bg-gray-200/80 text-text-secondary"
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tab Content */}
            <div className="pt-3">
              {commandTab === "attention" && (
                (data?.commandCenter?.needsAttention || []).length === 0 ? (
                  <div className="py-10 text-center">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2.5">
                      <CheckCircle size={20} />
                    </div>
                    <p className="text-sm font-bold text-text-primary">All Clear — Zero Urgent Alerts</p>
                    <p className="text-xs text-text-muted mt-0.5">
                      No overdue returns, declined cards, or expiring fleet documents.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/60 max-h-[235px] overflow-y-auto scrollbar-thin">
                    {(data.commandCenter.needsAttention || []).map((item: any) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 py-2.5 px-1 hover:bg-gray-50/70 rounded-lg transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              item.severity === "red" ? "bg-red-600" : "bg-blue-600"
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-[10px] font-bold uppercase tracking-wide ${
                                  item.severity === "red" ? "text-red-600" : "text-blue-600"
                                }`}
                              >
                                {item.category}
                              </span>
                              <span className="text-xs sm:text-sm font-semibold text-text-primary truncate">
                                {item.title}
                              </span>
                            </div>
                            <p className="text-[11px] text-text-muted truncate">{item.subtitle}</p>
                          </div>
                        </div>
                        <Link
                          href={item.href}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-white hover:bg-gray-50 text-[11px] font-semibold text-text-primary shrink-0 transition-colors"
                        >
                          <span>{item.cta}</span>
                          <ArrowRight size={11} className="text-text-muted" />
                        </Link>
                      </div>
                    ))}
                  </div>
                )
              )}

              {commandTab === "dispatch" && (
                (data?.commandCenter?.todayPickups?.length || 0) === 0 &&
                (data?.commandCenter?.todayReturns?.length || 0) === 0 ? (
                  <div className="py-10 text-center">
                    <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-2.5">
                      <CalendarClock size={20} />
                    </div>
                    <p className="text-sm font-bold text-text-primary">No Pickups or Returns Today</p>
                    <p className="text-xs text-text-muted mt-0.5">
                      Schedule a new handover or check the{" "}
                      <Link href="/calendar" className="text-blue-600 font-semibold hover:underline">
                        Calendar
                      </Link>
                      .
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border/60 max-h-[235px] overflow-y-auto scrollbar-thin">
                    {(data?.commandCenter?.todayPickups || []).map((p: any) => (
                      <Link
                        key={`pk-${p._id}`}
                        href={`/bookings/${p._id}`}
                        className="flex items-center justify-between gap-3 py-2.5 px-1 hover:bg-gray-50/70 rounded-lg transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/80 text-[10px] font-bold shrink-0">
                            PICKUP
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-text-primary truncate">
                              {p.vehicle} <span className="text-xs font-mono text-text-muted">({p.plate})</span>
                            </p>
                            <p className="text-[11px] text-text-muted truncate">
                              {p.customer} • Driver: {p.driver}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {p.remotelySigned && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                              Signed
                            </span>
                          )}
                          <span className="text-xs font-bold text-text-secondary">{p.time}</span>
                        </div>
                      </Link>
                    ))}
                    {(data?.commandCenter?.todayReturns || []).map((r: any) => (
                      <Link
                        key={`rt-${r._id}`}
                        href={`/bookings/${r._id}`}
                        className="flex items-center justify-between gap-3 py-2.5 px-1 hover:bg-gray-50/70 rounded-lg transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold shrink-0">
                            RETURN
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-text-primary truncate">
                              {r.vehicle} <span className="text-xs font-mono text-text-muted">({r.plate})</span>
                            </p>
                            <p className="text-[11px] text-text-muted truncate">
                              {r.customer} • {r.driver}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-text-secondary shrink-0">{r.time}</span>
                      </Link>
                    ))}
                  </div>
                )
              )}

              {commandTab === "fleet" && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                        Idle Fleet (7+ Days)
                      </span>
                      <Link href="/units" className="text-[11px] font-semibold text-blue-600 hover:underline">
                        Units →
                      </Link>
                    </div>
                    {(data?.commandCenter?.idleVehicles || []).length === 0 ? (
                      <p className="text-xs text-text-muted py-4">All available vehicles rented recently.</p>
                    ) : (
                      <div className="divide-y divide-border/50 border border-border/70 rounded-xl overflow-hidden bg-surface/40">
                        {(data.commandCenter.idleVehicles || []).slice(0, 4).map((v: any) => (
                          <Link
                            key={v._id}
                            href={`/units/${v._id}`}
                            className="flex items-center justify-between px-3 py-2 text-xs hover:bg-white transition-colors"
                          >
                            <span className="font-semibold text-text-primary truncate">
                              {v.name} <span className="text-[11px] text-text-muted font-normal">({v.plate})</span>
                            </span>
                            <span className="text-[11px] font-bold text-blue-600 shrink-0 ml-2">
                              {v.idleDays}d free
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
                        Open Receivables
                      </span>
                      <Link href="/finance/invoices?openOnly=true" className="text-[11px] font-semibold text-red-600 hover:underline">
                        Invoices →
                      </Link>
                    </div>
                    {(data?.commandCenter?.agedDebtors || []).length === 0 ? (
                      <p className="text-xs text-emerald-700 font-medium py-4">Zero overdue receivables.</p>
                    ) : (
                      <div className="divide-y divide-border/50 border border-border/70 rounded-xl overflow-hidden bg-surface/40">
                        {(data.commandCenter.agedDebtors || []).slice(0, 4).map((d: any, i: number) => (
                          <Link
                            key={i}
                            href={`/finance/invoices/${d.invoiceId}`}
                            className="flex items-center justify-between px-3 py-2 text-xs hover:bg-white transition-colors"
                          >
                            <span className="font-semibold text-text-primary truncate">
                              {d.customerName}
                              {d.daysOverdue > 0 && (
                                <span className="text-[10px] text-red-600 font-bold ml-1">({d.daysOverdue}d)</span>
                              )}
                            </span>
                            <span className="text-[11px] font-bold text-red-600 shrink-0 ml-2">
                              AED {Number(d.amountDue || 0).toLocaleString()}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Clean Footer Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-border/60 text-xs text-text-muted">
            <div className="flex items-center gap-4">
              <span>
                Cash:{" "}
                <strong className="text-text-secondary">
                  AED {Number(data?.commandCenter?.todayCollections?.cash || 0).toLocaleString()}
                </strong>
              </span>
              <span>
                Card:{" "}
                <strong className="text-text-secondary">
                  AED {Number(data?.commandCenter?.todayCollections?.card || 0).toLocaleString()}
                </strong>
              </span>
            </div>
            {(data?.commandCenter?.activeBlacklistCount || 0) > 0 && (
              <Link
                href="/blacklist"
                className="inline-flex items-center gap-1 text-red-600 font-semibold hover:underline"
              >
                <Ban size={12} /> {data.commandCenter.activeBlacklistCount} Active Blacklist Record(s)
              </Link>
            )}
          </div>
        </div>

        {/* Right: Clean Finance Snapshot + UAE Portals */}
        <div className="col-span-12 xl:col-span-5 bg-card border border-border rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between pb-3 border-b border-border/70">
            <div>
              <h2 className="text-base font-bold text-text-primary">UAE Finance &amp; Tolls</h2>
              <p className="text-xs text-text-muted mt-0.5">Live treasury, VAT &amp; portal charges</p>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <Link href="/finance" className="text-blue-600 hover:underline">
                Finance →
              </Link>
              <Link href="/tolls-fines" className="text-brand hover:underline">
                Tolls →
              </Link>
            </div>
          </div>

          {/* Clean 2x2 Finance Grid (Crisp white cards with left dot, no pastel clutter) */}
          <div className="grid grid-cols-2 gap-3">
            <Link
              href="/finance/payments?tab=deposits"
              className="rounded-xl border border-border/80 bg-surface/50 hover:bg-white hover:border-blue-300 p-3.5 transition-all"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary">
                <span className="w-2 h-2 rounded-full bg-blue-600" />
                Deposits Held
              </div>
              <div className="text-base font-bold text-text-primary mt-1">
                AED {Number(data?.financeOverview?.depositsHeld || 0).toLocaleString()}
              </div>
            </Link>
            <Link
              href="/finance/invoices?openOnly=true"
              className="rounded-xl border border-border/80 bg-surface/50 hover:bg-white hover:border-red-300 p-3.5 transition-all"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary">
                <span className="w-2 h-2 rounded-full bg-red-600" />
                Receivables Due
              </div>
              <div className="text-base font-bold text-red-600 mt-1">
                AED {Number(data?.financeOverview?.outstandingReceivables || 0).toLocaleString()}
              </div>
            </Link>
            <Link
              href="/finance"
              className="rounded-xl border border-border/80 bg-surface/50 hover:bg-white hover:border-emerald-300 p-3.5 transition-all"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary">
                <span className="w-2 h-2 rounded-full bg-emerald-600" />
                Monthly Net Flow
              </div>
              <div className="text-base font-bold text-emerald-700 mt-1">
                AED {Number(data?.financeOverview?.netProfitThisMonth || 0).toLocaleString()}
              </div>
            </Link>
            <Link
              href="/finance/accounts"
              className="rounded-xl border border-border/80 bg-surface/50 hover:bg-white hover:border-blue-300 p-3.5 transition-all"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-text-secondary">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                Net UAE VAT (5%)
              </div>
              <div className="text-base font-bold text-text-primary mt-1">
                AED {Number(data?.financeOverview?.vatNetPayable || 0).toLocaleString()}
              </div>
            </Link>
          </div>

          {/* Clean UAE Portals Strip */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted mb-2">
              UAE Authorities Summary
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { label: "RTA", stats: data?.tollsConnections?.rta, Icon: RtaLogoIcon },
                { label: "Salik", stats: data?.tollsConnections?.salik, Icon: SalikLogoIcon },
                { label: "Darb", stats: data?.tollsConnections?.darb, Icon: DarbLogoIcon },
                { label: "Police", stats: data?.tollsConnections?.dubaiPolice, Icon: DubaiPoliceLogoIcon },
              ].map((c) => {
                const Icon = c.Icon;
                return (
                  <Link
                    key={c.label}
                    href="/tolls-fines"
                    className="rounded-xl border border-border/80 bg-white hover:border-gray-300 hover:shadow-xs p-2.5 transition-all"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-text-secondary">{c.label}</span>
                      <Icon size={15} />
                    </div>
                    <div className="text-xs font-extrabold text-text-primary mt-1.5 truncate">
                      AED {Number(c.stats?.amount || 0).toLocaleString()}
                    </div>
                    <div className="text-[10px] text-text-muted mt-0.5">
                      {c.stats?.count || 0} item(s)
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ===== Charts Row 1 ===== */}
      <div className="grid grid-cols-12 gap-6">
        {/* Rentals Per Month Chart (Upgraded with summary stats + Royal Blue bars) */}
        <div className="col-span-12 lg:col-span-8 bg-card rounded-2xl border border-border p-6 card-hover animate-fade-in-up stagger-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-bold text-text-primary">Rentals per Month</h2>
                <p className="text-xs text-text-muted mt-0.5">
                  Contract volume by rental month ({rentalsYear})
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="hidden sm:flex items-center gap-3 text-xs bg-surface px-3 py-1.5 rounded-xl border border-border/60">
                  <span>
                    Total: <strong className="text-blue-600">{totalYearRentals}</strong>
                  </span>
                  <span className="text-border">|</span>
                  <span>
                    Peak:{" "}
                    <strong className="text-text-primary">
                      {peakRentalMonth.month} ({peakRentalMonth.rentals})
                    </strong>
                  </span>
                  <span className="text-border">|</span>
                  <span>
                    Avg: <strong className="text-text-primary">{avgMonthlyRentals}/mo</strong>
                  </span>
                </div>
                <select
                  value={rentalsYear}
                  onChange={handleYearChange}
                  className="text-xs sm:text-sm font-semibold border border-border rounded-xl px-3 py-1.5 text-text-primary bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all cursor-pointer"
                >
                  <option value={currentYear}>{currentYear}</option>
                  <option value={currentYear - 1}>{currentYear - 1}</option>
                  <option value={currentYear - 2}>{currentYear - 2}</option>
                </select>
              </div>
            </div>
            <div className={`transition-opacity duration-200 ${isChartUpdating ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
              {rentalsPerMonthData.length > 0 ? (
                <BarChartComponent
                  data={rentalsPerMonthData}
                  bars={[{ dataKey: "rentals", color: "#2563EB", gradientTo: "#60A5FA", name: "Contracts" }]}
                  height={265}
                  valueSuffix="contracts"
                />
              ) : (
                <div className="flex items-center justify-center h-[265px] text-text-muted text-sm">No rental data yet</div>
              )}
            </div>
          </div>
        </div>

        {/* Vehicle Availability */}
        <div className="col-span-12 lg:col-span-4 bg-card rounded-2xl border border-border p-6 card-hover animate-fade-in-up stagger-7">
          <h2 className="text-base font-bold text-text-primary mb-1">Vehicle Availability</h2>
          <p className="text-xs text-text-muted mb-4">Fleet distribution status</p>
          <div className="flex justify-center mb-6">
            <DonutChart
              data={vehicleAvailabilityData}
              centerLabel="Total"
              centerValue={stats.totalVehicles}
              size={210}
              innerRadius={66}
              outerRadius={90}
            />
          </div>
          <div className="space-y-2.5">
            {vehicleAvailabilityData.map((item: any) => (
              <div key={item.name} className="flex items-center justify-between text-sm group/item hover:bg-gray-50 rounded-lg px-2 py-1.5 -mx-2 transition-colors">
                <div className="flex items-center gap-2.5 text-text-secondary">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </div>
                <span className="font-semibold text-text-primary">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ===== Charts Row 2 ===== */}
      <div className="grid grid-cols-12 gap-6">
        {/* Revenue History (Upgraded with live year filter, summary metrics & crisp formatting) */}
        <div className="col-span-12 bg-card rounded-2xl border border-border p-6 card-hover animate-fade-in-up">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-bold text-text-primary">Revenue History</h2>
              <p className="text-xs text-text-muted mt-0.5">
                Monthly rental revenue trend in AED ({revenueYear})
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="hidden sm:flex items-center gap-3 text-xs bg-surface px-3 py-1.5 rounded-xl border border-border/60">
                <span>
                  Total:{" "}
                  <strong className="text-emerald-700">
                    AED {totalYearRevenue.toLocaleString()}
                  </strong>
                </span>
                <span className="text-border">|</span>
                <span>
                  Best:{" "}
                  <strong className="text-text-primary">
                    {peakRevenueMonth.month} (AED {Number(peakRevenueMonth.revenue || 0).toLocaleString()})
                  </strong>
                </span>
                <span className="text-border">|</span>
                <span>
                  Avg: <strong className="text-text-primary">AED {avgMonthlyRevenue.toLocaleString()}/mo</strong>
                </span>
              </div>
              <select
                value={revenueYear}
                onChange={handleRevenueYearChange}
                className="text-xs sm:text-sm font-semibold border border-border rounded-xl px-3 py-1.5 text-text-primary bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all cursor-pointer"
              >
                <option value={currentYear}>{currentYear}</option>
                <option value={currentYear - 1}>{currentYear - 1}</option>
                <option value={currentYear - 2}>{currentYear - 2}</option>
              </select>
            </div>
          </div>
          <div className={`transition-opacity duration-200 ${isChartUpdating ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
            {revenueChartData.length > 0 ? (
              <LineChartComponent
                data={revenueChartData}
                lines={[{ dataKey: "revenue", color: "#10B981", name: "Revenue" }]}
                height={265}
                useArea
                currencyPrefix="AED"
              />
            ) : (
              <div className="flex items-center justify-center h-[265px] text-text-muted text-sm">No revenue data yet</div>
            )}
          </div>
        </div>
      </div>

      <CreateContractModal 
        isOpen={isContractModalOpen} 
        onClose={() => setIsContractModalOpen(false)} 
        onSuccess={() => {
          setIsContractModalOpen(false);
          invalidateClientCache();
          fetchDashboardData(rentalsYear, revenueYear, false);
        }}
      />

      <CreateUnitModal
        isOpen={isUnitModalOpen}
        onClose={() => setIsUnitModalOpen(false)}
        onSuccess={() => {
          setIsUnitModalOpen(false);
          invalidateClientCache();
          fetchDashboardData(rentalsYear, revenueYear, false);
        }}
      />
    </div>
  );
}
