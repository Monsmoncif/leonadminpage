"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  Users,
  FileText,
  Receipt,
  Ban,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { ExecutiveCarIcon } from "@/components/icons/ExecutiveCarIcon";

export default function GlobalSearchModal() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any>({
    units: [],
    clients: [],
    contracts: [],
    invoices: [],
    blacklist: [],
  });

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
        setMobileOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFocused(false);
        setMobileOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      setTimeout(() => mobileInputRef.current?.focus(), 40);
    }
  }, [mobileOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults({ units: [], clients: [], contracts: [], invoices: [], blacklist: [] });
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          cache: "no-store",
        });
        if (res.ok && !cancelled) {
          setResults(await res.json());
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const navigate = (href: string) => {
    setFocused(false);
    setMobileOpen(false);
    setQuery("");
    router.push(href);
  };

  const trimmedLen = query.trim().length;
  const showResultsDropdown = (focused || mobileOpen) && trimmedLen >= 2;
  const totalMatches =
    (results.units?.length || 0) +
    (results.clients?.length || 0) +
    (results.contracts?.length || 0) +
    (results.invoices?.length || 0) +
    (results.blacklist?.length || 0);

  return (
    <div ref={containerRef} className="relative">
      {/* Desktop Inline Search Bar (Clean, No Ctrl+K badge) */}
      <div className="hidden md:flex items-center relative w-64 lg:w-80">
        <Search
          size={15}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!focused) setFocused(true);
          }}
          placeholder="Search car, plate, client, contract..."
          className="w-full h-10 pl-9 pr-8 rounded-xl border border-border bg-gray-50/80 hover:bg-white focus:bg-white text-xs sm:text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand/15 focus:border-brand transition-all"
        />
        {loading ? (
          <Loader2
            size={14}
            className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-text-muted pointer-events-none"
          />
        ) : query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-text-muted hover:text-text-primary rounded-md cursor-pointer"
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        ) : null}
      </div>

      {/* Mobile Search Toggle Button */}
      <button
        type="button"
        onClick={() => setMobileOpen((prev) => !prev)}
        className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center text-text-secondary hover:bg-surface hover:text-text-primary transition-all cursor-pointer"
        aria-label="Search"
      >
        <Search size={18} />
      </button>

      {/* Mobile Inline Input Dropdown (only on small screens) */}
      {mobileOpen && (
        <div className="md:hidden absolute right-0 top-full mt-2 w-[88vw] max-w-[360px] bg-white border border-border rounded-2xl shadow-xl p-2.5 z-50 animate-fade-in">
          <div className="relative flex items-center">
            <Search size={14} className="absolute left-3 text-text-muted pointer-events-none" />
            <input
              ref={mobileInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search car, plate, client, contract..."
              className="w-full h-9 pl-8 pr-8 rounded-xl border border-border bg-gray-50 focus:bg-white text-xs text-text-primary placeholder:text-text-muted outline-none focus:border-brand"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 text-text-muted hover:text-text-primary p-0.5 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean Anchored Search Results Dropdown */}
      {showResultsDropdown && (
        <div
          className={`absolute right-0 ${
            mobileOpen ? "top-[calc(100%+58px)] md:top-full" : "top-full"
          } mt-2 w-[90vw] sm:w-[440px] max-w-[460px] bg-white border border-border rounded-2xl shadow-xl shadow-black/[0.08] overflow-hidden z-50 animate-fade-in`}
        >
          <div className="max-h-[65vh] overflow-y-auto p-2.5 space-y-3 scrollbar-thin">
            {loading && totalMatches === 0 ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs text-text-muted">
                <Loader2 size={15} className="animate-spin text-brand" />
                <span>Searching fleet &amp; records...</span>
              </div>
            ) : !loading && totalMatches === 0 ? (
              <div className="py-6 text-center text-xs text-text-muted">
                No matches found for &ldquo;{query.trim()}&rdquo;.
              </div>
            ) : (
              <>
                {results.blacklist?.length > 0 && (
                  <div>
                    <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-red-600">
                      Blacklist Alerts
                    </div>
                    <div className="space-y-0.5">
                      {results.blacklist.map((b: any) => (
                        <button
                          key={b._id}
                          type="button"
                          onClick={() => navigate("/blacklist")}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-red-50/70 hover:bg-red-50 text-left cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-2 text-xs font-bold text-red-700 truncate">
                            <Ban size={14} className="shrink-0" />
                            <span className="truncate">{b.fullName} — {b.reason}</span>
                          </span>
                          <ArrowRight size={13} className="text-red-600 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {results.units?.length > 0 && (
                  <div>
                    <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Vehicles
                    </div>
                    <div className="space-y-0.5">
                      {results.units.map((u: any) => (
                        <button
                          key={u._id}
                          type="button"
                          onClick={() => navigate(`/units/${u._id}`)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-gray-50 text-left cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <ExecutiveCarIcon size={15} className="text-blue-600 shrink-0" />
                            <span className="text-xs font-semibold text-text-primary truncate">
                              {u.make} {u.model} {u.year ? `(${u.year})` : ""}
                            </span>
                            <span className="text-[11px] font-mono text-text-muted shrink-0">{u.plate}</span>
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-text-secondary shrink-0">
                            {u.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {results.clients?.length > 0 && (
                  <div>
                    <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Customers
                    </div>
                    <div className="space-y-0.5">
                      {results.clients.map((c: any) => (
                        <button
                          key={c._id}
                          type="button"
                          onClick={() => navigate(`/clients/${c._id}`)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-gray-50 text-left cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Users size={15} className="text-emerald-600 shrink-0" />
                            <span className="text-xs font-semibold text-text-primary truncate">
                              {c.companyName || c.name}
                            </span>
                            <span className="text-[11px] text-text-muted truncate">{c.phone}</span>
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              c.status === "Blacklisted"
                                ? "bg-red-50 text-red-700"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {c.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {results.contracts?.length > 0 && (
                  <div>
                    <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Contracts
                    </div>
                    <div className="space-y-0.5">
                      {results.contracts.map((c: any) => (
                        <button
                          key={c._id}
                          type="button"
                          onClick={() => navigate(`/bookings/${c._id}`)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-gray-50 text-left cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <FileText size={15} className="text-brand shrink-0" />
                            <span className="text-xs font-semibold text-text-primary truncate">
                              #{c.contractNumber || String(c._id).slice(-6)} —{" "}
                              {c.clientId?.name || c.personalizedPersonName || "Client"}
                            </span>
                            {c.unitId && (
                              <span className="text-[11px] text-text-muted truncate">
                                {c.unitId.make} {c.unitId.model} ({c.unitId.plate})
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 shrink-0">
                            {c.status}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {results.invoices?.length > 0 && (
                  <div>
                    <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Tax Invoices
                    </div>
                    <div className="space-y-0.5">
                      {results.invoices.map((inv: any) => (
                        <button
                          key={inv._id}
                          type="button"
                          onClick={() => navigate(`/finance/invoices/${inv._id}`)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-gray-50 text-left cursor-pointer transition-colors"
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Receipt size={15} className="text-blue-600 shrink-0" />
                            <span className="text-xs font-semibold text-text-primary">{inv.invoiceNumber}</span>
                            <span className="text-[11px] text-text-muted truncate">{inv.customerName}</span>
                          </span>
                          <span className="text-xs font-bold text-text-primary shrink-0">
                            AED {Number(inv.totalAmount || 0).toLocaleString()}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
