"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  LayoutDashboard,
  CalendarCheck,
  CalendarDays,
  Users,
  UserCog,
  ClipboardCheck,
  AlertTriangle,
  PieChart,
  Bell,
  Shield,
  Settings,
  LogOut,
  ClipboardList,
  ChevronsLeft,
  ChevronsRight,
  X,
  Wallet,
  Receipt,
  CreditCard,
  ShieldAlert,
  ChevronDown,
  Ban,
  Building2,
  Landmark,
} from "lucide-react";
import { useState, useEffect } from "react";
import { useSidebar } from "@/components/layout/SidebarContext";
import { ExecutiveCarIcon } from "@/components/icons/ExecutiveCarIcon";
import { useUnreadNotifications } from "@/lib/unread-notifications";

/* ── Navigation structure ───────────────────────────────────────── */

interface NavChildItem {
  name: string;
  href: string;
  icon: any;
  exact?: boolean;
}

interface NavItem {
  name: string;
  href: string;
  icon: any;
  children?: NavChildItem[];
}

const sections: { label: string; items: NavItem[] }[] = [
  {
    label: "Main",
    items: [
      { name: "Dashboard", href: "/", icon: LayoutDashboard },
      { name: "Contracts", href: "/bookings", icon: CalendarCheck },
      { name: "Units", href: "/units", icon: ExecutiveCarIcon },
      { name: "Calendar", href: "/calendar", icon: CalendarDays },
      { name: "Clients", href: "/clients", icon: Users },
      { name: "Blacklist", href: "/blacklist", icon: Ban },
      { name: "Drivers", href: "/drivers", icon: UserCog },
    ],
  },
  {
    label: "Operations",
    items: [
      {
        name: "Finance",
        href: "/finance",
        icon: Wallet,
        children: [
          { name: "Overview", href: "/finance", icon: Wallet, exact: true },
          { name: "Invoices", href: "/finance/invoices", icon: Receipt },
          { name: "Payments", href: "/finance/payments", icon: CreditCard },
          { name: "Expenses & Suppliers", href: "/finance/expenses", icon: Building2 },
          { name: "Cashbox & Bank", href: "/finance/accounts", icon: Landmark },
        ],
      },
      { name: "Tolls & Fines", href: "/tolls-fines", icon: ShieldAlert },
      { name: "Inspections", href: "/inspections", icon: ClipboardCheck },
      { name: "Damages", href: "/damages", icon: AlertTriangle },
      { name: "Reports", href: "/reports", icon: PieChart },
    ],
  },
  {
    label: "System",
    items: [
      { name: "Activity Logs", href: "/logs", icon: ClipboardList },
      { name: "Notifications", href: "/notifications", icon: Bell },
      { name: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

/* ── Component ──────────────────────────────────────────────────── */

export default function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { collapsed, setCollapsed } = useSidebar();
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => ({
    Finance: pathname.startsWith("/finance"),
  }));
  /* Unread badge – shared single poller (count-only, 30s, pauses when tab hidden) */
  const unreadCount = useUnreadNotifications(true);

  useEffect(() => {
    if (pathname.startsWith("/finance")) {
      setOpenGroups((prev) => ({ ...prev, Finance: true }));
    }
  }, [pathname]);

  const isActive = (href: string, exact = false) => {
    if (href === "/" || exact) return pathname === href;
    return pathname.startsWith(href);
  };

  const handleLogout = () => {
    signOut({ callbackUrl: "/login" });
  };

  return (
    <>
      {/* Mobile & Tablet Backdrop */}
      {!collapsed && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[40] lg:hidden transition-opacity"
          onClick={() => setCollapsed(true)}
        />
      )}

      <aside
        className={`fixed left-0 top-0 bottom-0 z-50 flex flex-col bg-white border-r border-border transition-all duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] ${
          collapsed ? "-translate-x-full lg:translate-x-0 lg:w-[78px]" : "translate-x-0 w-[270px] lg:w-[260px]"
        }`}
      >
      {/* ── Brand header ────────────────────────────────────── */}
      <div className="relative flex items-center px-4 h-[64px] sm:h-[68px] border-b border-border/50 shrink-0 justify-between">
        <div
          className={`flex flex-col overflow-hidden transition-all duration-300 ${
            collapsed ? "w-0 opacity-0" : "w-auto opacity-100"
          }`}
        >
          <span className="text-[15px] font-bold text-text-primary tracking-tight whitespace-nowrap">
            Leon Rent Car
          </span>
          <span className="text-[11px] text-text-muted font-semibold whitespace-nowrap">
            Fleet Management
          </span>
        </div>

        {/* Mobile/Tablet Close Button */}
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="lg:hidden p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-text-muted hover:text-text-primary hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          aria-label="Close menu"
        >
          <X size={18} strokeWidth={2.2} />
        </button>

        {/* Collapse toggle (Desktop only) */}
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className={`hidden lg:flex absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white border border-border shadow-sm items-center justify-center text-text-muted hover:text-brand hover:border-brand/30 hover:shadow-md transition-all duration-200 z-10 cursor-pointer`}
        >
          {collapsed ? (
            <ChevronsRight size={13} strokeWidth={2.6} />
          ) : (
            <ChevronsLeft size={13} strokeWidth={2.6} />
          )}
        </button>
      </div>

      {/* ── Navigation ──────────────────────────────────────── */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar py-3 px-2.5">
        {sections.map((section, sIdx) => (
          <div key={section.label} className={sIdx > 0 ? "mt-4" : ""}>
            {/* Section label */}
            <div
              className={`flex items-center h-5 mb-1 transition-all duration-300 ${
                collapsed ? "justify-center" : "px-2.5"
              }`}
            >
              {collapsed ? (
                <div className="w-4 h-[1px] bg-border/80 rounded-full" />
              ) : (
                <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-text-muted select-none">
                  {section.label}
                </span>
              )}
            </div>

            {/* Nav items */}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const hasChildren = Boolean(item.children && item.children.length > 0);
                const active = isActive(item.href);
                const isGroupOpen = Boolean(openGroups[item.name]);
                const isNotif = item.name === "Notifications";

                if (hasChildren && !collapsed) {
                  return (
                    <li key={item.name} className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenGroups((prev) => ({ ...prev, [item.name]: !prev[item.name] }))
                        }
                        className={`
                          w-full relative flex items-center justify-between gap-2.5 rounded-xl px-3 py-2
                          text-[13.5px] ${active ? "font-bold" : "font-semibold"}
                          transition-all duration-200 ease-out cursor-pointer
                          ${
                            active
                              ? "bg-brand/[0.08] text-brand shadow-[inset_0_0_0_1px_rgba(229,57,53,0.08)]"
                              : "text-text-secondary hover:bg-surface hover:text-text-primary"
                          }
                          group
                        `}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`shrink-0 transition-all duration-200 ${
                              active
                                ? "text-brand drop-shadow-[0_0_6px_rgba(229,57,53,0.25)]"
                                : "text-text-muted group-hover:text-text-secondary"
                            }`}
                          >
                            <item.icon size={19} strokeWidth={active ? 2.6 : 2.2} />
                          </span>
                          <span className="truncate whitespace-nowrap">{item.name}</span>
                        </span>
                        <ChevronDown
                          size={16}
                          className={`shrink-0 transition-transform duration-200 ${
                            isGroupOpen ? "rotate-180" : ""
                          } ${active ? "text-brand" : "text-text-muted"}`}
                        />
                      </button>

                      {isGroupOpen && (
                        <ul className="mt-1 ml-4 pl-2.5 border-l border-border/70 space-y-0.5">
                          {item.children!.map((sub) => {
                            const subActive = isActive(sub.href, sub.exact);
                            return (
                              <li key={sub.href}>
                                <Link
                                  href={sub.href}
                                  onClick={() => {
                                    if (window.innerWidth < 1024) {
                                      setCollapsed(true);
                                    }
                                  }}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] transition-colors ${
                                    subActive
                                      ? "bg-brand/10 text-brand font-bold"
                                      : "text-text-secondary font-medium hover:bg-surface hover:text-text-primary"
                                  }`}
                                >
                                  <sub.icon
                                    size={15}
                                    strokeWidth={subActive ? 2.5 : 2}
                                    className={subActive ? "text-brand" : "text-text-muted"}
                                  />
                                  <span className="truncate">{sub.name}</span>
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                }

                return (
                  <li key={item.name} className="relative">
                    <Link
                      href={item.href}
                      onMouseEnter={() => setHoveredItem(item.name)}
                      onMouseLeave={() => setHoveredItem(null)}
                      onClick={() => {
                        if (window.innerWidth < 1024) {
                          setCollapsed(true);
                        }
                      }}
                      className={`
                        relative flex items-center gap-2.5 rounded-xl
                        text-[13.5px] ${active ? "font-bold" : "font-semibold"}
                        transition-all duration-200 ease-out
                        ${collapsed ? "justify-center px-0 py-2.5 mx-auto w-10 h-10" : "px-3 py-2"}
                        ${
                          active
                            ? "bg-brand/[0.08] text-brand shadow-[inset_0_0_0_1px_rgba(229,57,53,0.08)]"
                            : "text-text-secondary hover:bg-surface hover:text-text-primary"
                        }
                        group
                      `}
                    >
                      {/* Icon */}
                      <span
                        className={`shrink-0 transition-all duration-200 ${
                          active
                            ? "text-brand drop-shadow-[0_0_6px_rgba(229,57,53,0.25)]"
                            : "text-text-muted group-hover:text-text-secondary"
                        }`}
                      >
                        <item.icon size={item.name === "Units" ? 16 : 19} strokeWidth={active ? 2.6 : 2.2} />
                      </span>

                      {/* Label */}
                      {!collapsed && (
                        <span className="truncate whitespace-nowrap">{item.name}</span>
                      )}

                      {/* Notification badge */}
                      {isNotif && unreadCount > 0 && (
                        <span
                          className={`
                            flex items-center justify-center bg-brand text-white text-[10px] font-bold rounded-full shadow-sm shadow-brand/30
                            ${collapsed ? "absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1" : "ml-auto min-w-[20px] h-5 px-1.5"}
                          `}
                        >
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                      )}
                    </Link>

                    {/* Tooltip for collapsed mode */}
                    {collapsed && hoveredItem === item.name && (
                      <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 z-[60] pointer-events-none">
                        <div className="relative bg-[#1A1D1F] text-white text-xs font-semibold py-1.5 px-3 rounded-lg shadow-xl whitespace-nowrap">
                          {item.name}
                          {isNotif && unreadCount > 0 && (
                            <span className="ml-2 bg-brand rounded-full px-1.5 py-0.5 text-[10px]">
                              {unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* ── Logout ──────────────────────────────── */}
      <div className="shrink-0 border-t border-border/50 p-2.5">
        <button
          onClick={handleLogout}
          className={`
            flex items-center gap-2.5 rounded-xl text-[13.5px] font-semibold
            text-text-secondary hover:bg-red-50/80 hover:text-red-600
            transition-all duration-200 w-full group
            ${collapsed ? "justify-center p-2 mx-auto w-10 h-10" : "px-3 py-2"}
          `}
        >
          <LogOut
            size={19}
            strokeWidth={2.2}
            className="shrink-0 text-text-muted group-hover:text-red-500 transition-colors"
          />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
    </>
  );
}
