"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Sparkles, Loader2, X, Building2, Plane, ShoppingBag, Home, Compass } from "lucide-react";
import {
  DeliveryLocationSuggestion,
  matchCuratedUaeLocations,
  UaePlaceCategory,
} from "@/lib/uae-locations";

interface DeliveryLocationAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  enableAi?: boolean;
}

const CATEGORY_STYLE: Record<UaePlaceCategory, { bg: string; icon: React.ElementType }> = {
  Airport: { bg: "bg-blue-50 text-blue-700 border-blue-200", icon: Plane },
  Hotel: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: Building2 },
  Mall: { bg: "bg-blue-50 text-blue-700 border-blue-200", icon: ShoppingBag },
  Residence: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: Home },
  Area: { bg: "bg-gray-100 text-text-secondary border-border", icon: Compass },
  Office: { bg: "bg-red-50 text-red-700 border-red-200", icon: MapPin },
};

export default function DeliveryLocationAutocomplete({
  value,
  onChange,
  placeholder = "Type a Dubai/UAE hotel, tower, airport, or address...",
  className = "",
  enableAi = true,
}: DeliveryLocationAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<DeliveryLocationSuggestion[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const justSelectedRef = useRef(false);

  const instantCurated = useMemo(() => matchCuratedUaeLocations(value, 6), [value]);

  const displayedSuggestions = useMemo(() => {
    const q = value.trim();
    if (!q || q.length < 2 || aiSuggestions.length === 0) {
      return instantCurated;
    }
    const merged: DeliveryLocationSuggestion[] = [];
    const seen = new Set<string>();
    const pushItem = (item: DeliveryLocationSuggestion) => {
      const key = item.name.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, "");
      if (!key || seen.has(key)) return;
      seen.add(key);
      merged.push(item);
    };
    for (const c of instantCurated.slice(0, 3)) pushItem(c);
    for (const a of aiSuggestions) pushItem(a);
    for (const c of instantCurated.slice(3)) pushItem(c);
    return merged.slice(0, 7);
  }, [value, instantCurated, aiSuggestions]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setHighlightIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!enableAi || !open) return;

    if (justSelectedRef.current) {
      justSelectedRef.current = false;
      return;
    }

    const q = value.trim();
    if (q.length < 2) {
      setAiSuggestions([]);
      setAiLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setAiLoading(true);
      try {
        const res = await fetch(`/api/ai/suggest-locations?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = await res.json();
        if (Array.isArray(json.suggestions)) {
          setAiSuggestions(json.suggestions);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          setAiSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setAiLoading(false);
        }
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, open, enableAi]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const handleSelect = (item: DeliveryLocationSuggestion) => {
    justSelectedRef.current = true;
    onChange(item.fullAddress || `${item.name}, ${item.area}`);
    setOpen(false);
    setHighlightIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || displayedSuggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIndex((prev) => (prev + 1) % displayedSuggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIndex((prev) => (prev <= 0 ? displayedSuggestions.length - 1 : prev - 1));
    } else if (e.key === "Enter" && highlightIndex >= 0 && highlightIndex < displayedSuggestions.length) {
      e.preventDefault();
      handleSelect(displayedSuggestions[highlightIndex]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setHighlightIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <MapPin
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-600 pointer-events-none"
        />
        <input
          ref={inputRef}
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setHighlightIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full pl-9 pr-16 py-2.5 rounded-xl border border-border bg-white text-sm text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none transition-all"
        />

        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setAiSuggestions([]);
                setOpen(true);
                inputRef.current?.focus();
              }}
              className="p-1 text-text-muted hover:text-text-primary rounded-md cursor-pointer"
              title="Clear location"
            >
              <X size={13} />
            </button>
          )}
          {enableAi && (
            <span
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${
                aiLoading
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
              }`}
              title={aiLoading ? "AI finding real UAE places..." : "AI real UAE place suggestions active"}
            >
              {aiLoading ? <Loader2 size={10} className="animate-spin" /> : <Sparkles size={10} />}
              <span>AI</span>
            </span>
          )}
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 bg-white border border-border rounded-xl shadow-xl overflow-hidden">
          <div className="px-3 py-1.5 bg-gray-50/90 border-b border-border/70 flex items-center justify-between text-[10px] font-semibold text-text-muted">
            <span className="flex items-center gap-1">
              <Sparkles size={11} className="text-blue-600" />
              {value.trim().length >= 2
                ? aiLoading
                  ? "AI searching real UAE locations..."
                  : "Real UAE / Dubai Delivery Places"
                : "Popular Dubai Delivery Locations (start typing any hotel, tower, or address)"}
            </span>
            {aiLoading && <Loader2 size={11} className="animate-spin text-blue-600" />}
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-border/40">
            {displayedSuggestions.length === 0 ? (
              <div className="px-3.5 py-4 text-xs text-text-muted text-center">
                {aiLoading
                  ? "Finding matching UAE places..."
                  : "No matching suggestions — you can keep your custom address."}
              </div>
            ) : (
              displayedSuggestions.map((item, idx) => {
                const cat = CATEGORY_STYLE[item.category] || CATEGORY_STYLE.Area;
                const CatIcon = cat.icon;
                const isActive = idx === highlightIndex;
                return (
                  <button
                    key={`${item.name}-${idx}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(item);
                    }}
                    onMouseEnter={() => setHighlightIndex(idx)}
                    className={`w-full px-3 py-2.5 text-left flex items-start justify-between gap-2.5 transition-colors cursor-pointer ${
                      isActive ? "bg-blue-50/75" : "hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-0.5 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${cat.bg}`}
                      >
                        <CatIcon size={13} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-text-primary truncate flex items-center gap-1.5">
                          <span className="truncate">{item.name}</span>
                          {item.source === "ai" && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-bold shrink-0">
                              AI
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-text-muted truncate mt-0.5">
                          {item.area}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 mt-0.5 ${cat.bg}`}
                    >
                      {item.category}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
