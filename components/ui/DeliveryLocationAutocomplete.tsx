"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  DeliveryLocationSuggestion,
  matchCuratedUaeLocations,
} from "@/lib/uae-locations";

interface DeliveryLocationAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  enableAi?: boolean;
}

export default function DeliveryLocationAutocomplete({
  value,
  onChange,
  placeholder = "e.g. Dubai Airport, Hotel, Marina...",
  className = "",
  enableAi = true,
}: DeliveryLocationAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<DeliveryLocationSuggestion[]>([]);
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
      return;
    }

    const timer = window.setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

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
        className="w-full p-2.5 pr-8 rounded-xl border border-border bg-white text-sm text-text-primary placeholder:text-text-muted focus:ring-2 focus:ring-brand/20 focus:border-brand outline-none"
      />

      {value && (
        <button
          type="button"
          onClick={() => {
            onChange("");
            setAiSuggestions([]);
            setOpen(true);
            inputRef.current?.focus();
          }}
          aria-label="Clear location"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary text-sm leading-none px-1 cursor-pointer"
        >
          ×
        </button>
      )}

      {open && displayedSuggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 bg-white border border-border rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-border/40">
          {displayedSuggestions.map((item, idx) => {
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
                className={`w-full px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                  isActive ? "bg-gray-100" : "hover:bg-gray-50"
                }`}
              >
                <div className="text-sm font-medium text-text-primary truncate">
                  {item.name}
                </div>
                {item.area && (
                  <div className="text-xs text-text-muted truncate mt-0.5">
                    {item.area}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
