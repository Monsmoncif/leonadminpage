"use client";

import { ChevronDown } from "lucide-react";
import { parseTimeToMinutes } from "@/lib/date-utils";

const HOURS: string[] = Array.from({ length: 12 }, (_, i) =>
  String(i + 1).padStart(2, "0")
);

const MINUTES: string[] = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0")
);

function parseTimeParts(value?: string): {
  hour: string;
  minute: string;
  period: "" | "AM" | "PM";
} {
  const mins = parseTimeToMinutes(value);
  if (mins === null) {
    return { hour: "", minute: "", period: "" };
  }
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const period: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return {
    hour: String(h12).padStart(2, "0"),
    minute: String(m).padStart(2, "0"),
    period,
  };
}

interface TimeSelectProps {
  value: string;
  onChange: (value: string) => void;
  allowEmpty?: boolean;
  emptyLabel?: string;
  fallbackTime?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

export default function TimeSelect({
  value,
  onChange,
  allowEmpty = false,
  fallbackTime = "10:00 AM",
  disabled = false,
  ariaLabel = "Time",
}: TimeSelectProps) {
  const { hour, minute, period } = parseTimeParts(value);
  const fallback = parseTimeParts(fallbackTime);
  const defaultHour = fallback.hour || "10";
  const defaultMinute = fallback.minute || "00";
  const defaultPeriod: "AM" | "PM" = fallback.period || "AM";

  const emitChange = (nextHour: string, nextMinute: string, nextPeriod: string) => {
    if (!nextHour && !nextMinute && !nextPeriod) {
      onChange("");
      return;
    }
    const h = nextHour || defaultHour;
    const m = nextMinute || "00";
    const p = nextPeriod === "PM" || nextPeriod === "AM" ? nextPeriod : defaultPeriod;
    onChange(`${h}:${m} ${p}`);
  };

  const handleHourChange = (nextHour: string) => {
    if (!nextHour) {
      if (allowEmpty) onChange("");
      return;
    }
    emitChange(nextHour, minute || "00", period || defaultPeriod);
  };

  const handleMinuteChange = (nextMinute: string) => {
    if (!nextMinute) {
      if (allowEmpty) onChange("");
      return;
    }
    emitChange(hour || defaultHour, nextMinute, period || defaultPeriod);
  };

  const handlePeriodChange = (nextPeriod: string) => {
    if (!nextPeriod) {
      if (allowEmpty) onChange("");
      return;
    }
    emitChange(hour || defaultHour, minute || defaultMinute, nextPeriod);
  };

  const isMuted = !hour;

  return (
    <div
      className={`flex items-center flex-1 min-w-0 rounded-xl border border-border bg-white focus-within:ring-2 focus-within:ring-brand/20 focus-within:border-brand transition-all overflow-hidden ${
        disabled ? "bg-gray-100 opacity-75" : ""
      }`}
    >
      {/* Hours (01 - 12) */}
      <div className="relative flex-1 min-w-[44px]">
        <select
          aria-label={`${ariaLabel} Hour`}
          value={hour}
          disabled={disabled}
          onChange={(e) => handleHourChange(e.target.value)}
          className={`w-full appearance-none bg-transparent py-2.5 pl-2 pr-5 text-center text-xs sm:text-sm font-medium outline-none cursor-pointer disabled:cursor-not-allowed ${
            isMuted ? "text-text-muted" : "text-text-primary"
          }`}
        >
          {(allowEmpty || !hour) && <option value="">HH</option>}
          {HOURS.map((h) => (
            <option key={h} value={h} className="text-text-primary">
              {h}
            </option>
          ))}
        </select>
        <ChevronDown
          size={12}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
        />
      </div>

      <span className="text-text-muted font-bold text-xs select-none shrink-0">:</span>

      {/* Minutes (00 - 59) */}
      <div className="relative flex-1 min-w-[44px]">
        <select
          aria-label={`${ariaLabel} Minute`}
          value={minute}
          disabled={disabled}
          onChange={(e) => handleMinuteChange(e.target.value)}
          className={`w-full appearance-none bg-transparent py-2.5 pl-2 pr-5 text-center text-xs sm:text-sm font-medium outline-none cursor-pointer disabled:cursor-not-allowed ${
            isMuted ? "text-text-muted" : "text-text-primary"
          }`}
        >
          {(allowEmpty || !minute) && <option value="">MM</option>}
          {MINUTES.map((m) => (
            <option key={m} value={m} className="text-text-primary">
              {m}
            </option>
          ))}
        </select>
        <ChevronDown
          size={12}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
        />
      </div>

      <div className="h-5 w-px bg-border/80 shrink-0" />

      {/* AM / PM */}
      <div className="relative w-[54px] sm:w-[58px] shrink-0 bg-gray-50/70">
        <select
          aria-label={`${ariaLabel} AM/PM`}
          value={period}
          disabled={disabled}
          onChange={(e) => handlePeriodChange(e.target.value)}
          className={`w-full appearance-none bg-transparent py-2.5 pl-1.5 pr-4.5 text-center text-xs sm:text-sm font-semibold outline-none cursor-pointer disabled:cursor-not-allowed ${
            isMuted ? "text-text-muted" : "text-text-primary"
          }`}
        >
          {(allowEmpty || !period) && <option value="">--</option>}
          <option value="AM" className="text-text-primary">
            AM
          </option>
          <option value="PM" className="text-text-primary">
            PM
          </option>
        </select>
        <ChevronDown
          size={12}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
        />
      </div>
    </div>
  );
}
