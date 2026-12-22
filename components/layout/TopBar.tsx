"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Settings, Bell, LogOut, ChevronDown } from "lucide-react";
import { useSession, signOut } from "next-auth/react";
import { useSidebar } from "@/components/layout/SidebarContext";
import { useUnreadNotifications } from "@/lib/unread-notifications";
import GlobalSearchModal from "@/components/layout/GlobalSearchModal";

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/bookings": "Bookings",
  "/units": "Units",
  "/calendar": "Calendar",
  "/clients": "Clients",
  "/blacklist": "Blacklist",
  "/drivers": "Drivers",
  "/finance": "Finance Overview",
  "/finance/invoices": "Tax Invoices",
  "/finance/payments": "Payments & Receipts",
  "/finance/expenses": "Expenses & Suppliers",
  "/finance/accounts": "Cashbox & Bank",
  "/tolls-fines": "Tolls & Fines",
  "/settings": "Settings",
  "/tracking": "Tracking",
  "/messages": "Messages",
  "/driver": "Driver Operations",
  "/driver/delivery": "Vehicle Handover",
  "/driver/return": "Vehicle Return",
  "/driver/handover": "Vehicle Handover",
  "/driver/notifications": "Notifications",
  "/driver/profile": "Profile",
  "/driver/contracts/new": "New Contract",
};

export default function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const { collapsed, setCollapsed } = useSidebar();
  
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  
  const [realAvatar, setRealAvatar] = useState("");
  const [realName, setRealName] = useState("");
  const [driverUnreadCount, setDriverUnreadCount] = useState(0);

  const isDriverRoute = pathname.startsWith("/driver");
  const sessionUserId = (session?.user as any)?.id as string | undefined;

  // Admin badge: one shared 30s count-only poller (shared with the Sidebar).
  const adminUnreadCount = useUnreadNotifications(!!session?.user && !isDriverRoute);
  const unreadCount = isDriverRoute ? driverUnreadCount : adminUnreadCount;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Profile is fetched once per logged-in user (not on every page navigation).
  useEffect(() => {
    if (!sessionUserId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/users/${sessionUserId}`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (data.avatarUrl) setRealAvatar(data.avatarUrl);
          if (data.name) setRealName(data.name);
        }
      } catch (error) {
        console.error("Failed to fetch user profile", error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId]);

  // Driver badge: only this driver's contracts (server-side filtered), every 30s while visible.
  useEffect(() => {
    if (!isDriverRoute || !sessionUserId) return;

    const fetchDriverNotifications = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`/api/contracts?driverId=${sessionUserId}&lite=true&skipStats=true`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();

        const myContracts = (data.contracts || []).filter((c: any) =>
          c.driverId?._id === sessionUserId || c.driverId === sessionUserId
        );

        let count = 0;
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        myContracts.forEach((contract: any) => {
          if (contract.status === "Active") {
            const endDate = new Date(contract.endDate);
            endDate.setHours(0, 0, 0, 0);
            if (endDate.getTime() <= today.getTime()) count++;
          }
        });
        setDriverUnreadCount(count);
      } catch (error) {
        console.error("Failed to fetch notifications");
      }
    };

    fetchDriverNotifications();
    const interval = setInterval(fetchDriverNotifications, 30000);
    return () => clearInterval(interval);
  }, [isDriverRoute, sessionUserId]);

  const title =
    pageTitles[pathname] ||
    (pathname.startsWith("/units/") ? "Unit Details" : "Overview");

  const displayUserName = realName || session?.user?.name || "User";
  const userInitials = displayUserName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();
  const displayImage = realAvatar || session?.user?.image;

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-border/50 h-[60px] sm:h-[72px] px-3 sm:px-6 flex items-center justify-between transition-all">
      {/* ── Left: Page Title ────────────────────────────────────── */}
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        {/* Mobile & Tablet Sidebar Toggle */}
        <button 
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="lg:hidden p-2 -ml-1 text-text-secondary hover:bg-surface hover:text-text-primary rounded-xl transition-colors cursor-pointer min-w-[40px] min-h-[40px] flex items-center justify-center shrink-0"
          id="mobile-sidebar-toggle"
          aria-label="Toggle navigation menu"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
        </button>
        <h1 className="text-base sm:text-xl font-bold text-text-primary capitalize tracking-tight truncate max-w-[160px] sm:max-w-none">
          {title}
        </h1>
      </div>

      {/* ── Right: Actions, Profile ─────────────────────── */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {!isDriverRoute && <GlobalSearchModal />}

        {/* Notifications */}
        <button 
          onClick={() => router.push(pathname.startsWith("/driver") ? "/driver/notifications" : "/notifications")}
          className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-text-secondary hover:bg-surface hover:text-text-primary transition-all duration-200"
        >
          <Bell size={18} strokeWidth={2} />
          {unreadCount > 0 && (
            <span className="absolute top-2 right-2 w-2 h-2 bg-brand rounded-full border-2 border-white shadow-sm ring-2 ring-brand/20 animate-pulse-dot" />
          )}
        </button>
        
        {/* Profile Dropdown */}
        <div className="relative ml-0.5 sm:ml-1" ref={dropdownRef}>
          <button 
            className={`flex items-center gap-2 p-1 pr-1.5 sm:pr-3 rounded-full border transition-all duration-200 ${
              dropdownOpen 
                ? "bg-surface border-border shadow-inner" 
                : "bg-white border-transparent hover:bg-surface hover:border-border/60"
            }`}
            onClick={() => setDropdownOpen(!dropdownOpen)}
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-brand/80 to-brand-dark overflow-hidden flex items-center justify-center text-white font-semibold text-xs shadow-sm shrink-0">
              {displayImage ? (
                <img src={displayImage} alt={displayUserName} className="w-full h-full object-cover" />
              ) : (
                userInitials
              )}
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-[13px] font-semibold text-text-primary leading-tight truncate max-w-[120px]">
                {displayUserName}
              </p>
            </div>
            <ChevronDown 
              size={14} 
              className={`text-text-muted transition-transform duration-200 hidden sm:block ${dropdownOpen ? "rotate-180" : ""}`} 
            />
          </button>
          
          {/* Dropdown Menu */}
          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white border border-border/80 rounded-2xl shadow-xl shadow-black/[0.04] py-1.5 z-50 animate-fade-in-up origin-top-right">
              {/* Profile Header (Mobile fallback or extra context) */}
              <div className="px-4 py-3 border-b border-border/50 mb-1">
                <p className="text-[13px] font-bold text-text-primary truncate">{displayUserName}</p>
                <p className="text-[11px] font-medium text-text-muted mt-0.5 truncate">
                  {pathname.startsWith("/driver") ? "Driver Account" : "Administrator"}
                </p>
              </div>

              <div className="px-1.5 space-y-0.5">
                <button 
                  onClick={() => {
                    setDropdownOpen(false);
                    router.push(pathname.startsWith("/driver") ? "/driver/profile" : "/settings");
                  }}
                  className="w-full px-3 py-2 text-left text-[13px] font-medium text-text-secondary hover:bg-surface hover:text-text-primary rounded-xl flex items-center gap-2.5 transition-colors"
                >
                  <Settings size={16} strokeWidth={2} className="text-text-muted" />
                  Account Settings
                </button>
                <button 
                  onClick={() => {
                    setDropdownOpen(false);
                    signOut({ callbackUrl: "/login" });
                  }}
                  className="w-full px-3 py-2 text-left text-[13px] font-medium text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-2.5 transition-colors group"
                >
                  <LogOut size={16} strokeWidth={2} className="text-red-500 group-hover:text-red-600" />
                  Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
