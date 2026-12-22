"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, ShieldCheck, AlertCircle, Ban, Plus, ExternalLink } from "lucide-react";

interface ClientReadinessBannerProps {
  clientId: string;
  compact?: boolean;
  showActions?: boolean;
  onStatusLoaded?: (status: "ready" | "warning" | "blocked", isBlacklisted: boolean) => void;
}

export default function ClientReadinessBanner({
  clientId,
  compact = false,
  showActions = false,
  onStatusLoaded,
}: ClientReadinessBannerProps) {
  const [readiness, setReadiness] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clientId) {
      setReadiness(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/clients/${clientId}/readiness`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        const r = data?.readiness || null;
        setReadiness(r);
        if (r && onStatusLoaded) {
          onStatusLoaded(r.status, Boolean(r.isBlacklisted));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  if (loading || !readiness) return null;

  // In compact mode (contract creation), stay quiet when completely ready
  if (compact && readiness.status === "ready") {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold">
        <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
        <span>Ready to Rent — Valid documents, zero blacklist flags, zero overdue balance.</span>
      </div>
    );
  }

  const isBlocked = readiness.status === "blocked";
  const isWarning = readiness.status === "warning";

  const containerCls = isBlocked
    ? "bg-red-50 border-red-300 text-red-900"
    : isWarning
    ? "bg-blue-50 border-blue-200 text-blue-950"
    : "bg-emerald-50 border-emerald-200 text-emerald-950";

  return (
    <div className={`rounded-2xl border p-4 space-y-2.5 ${containerCls}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {isBlocked ? (
            <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <Ban size={18} />
            </div>
          ) : isWarning ? (
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <AlertCircle size={18} />
            </div>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck size={18} />
            </div>
          )}
          <div>
            <p className="text-sm font-bold leading-tight">
              {isBlocked
                ? "DO NOT RENT — Customer Blocked / Flagged (محظور من التأجير)"
                : isWarning
                ? "Ready-to-Rent Check: Needs Attention (يرجى المراجعة قبل التسليم)"
                : "Ready to Rent (جاهز للتأجير)"}
            </p>
            <p className="text-xs opacity-80 mt-0.5">
              {isBlocked
                ? "Blacklist match or expired driving license detected."
                : isWarning
                ? `${readiness.alerts.length} alert(s) found on documents, unpaid balance, or tolls/fines.`
                : "Valid documents, clean blacklist status, and zero unpaid balances."}
            </p>
          </div>
        </div>

        {showActions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isBlocked && (
              <Link
                href={`/bookings/new?clientId=${clientId}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold shadow-xs transition-colors"
              >
                <Plus size={14} /> New Contract
              </Link>
            )}
            <Link
              href={`/blacklist?clientId=${clientId}`}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                readiness.isBlacklisted
                  ? "bg-red-600 text-white border-red-600 hover:bg-red-700"
                  : "bg-white text-text-primary border-border hover:bg-gray-50"
              }`}
            >
              <ShieldAlert size={13} />
              {readiness.isBlacklisted ? "View Blacklist Record" : "Add to Blacklist"}
              <ExternalLink size={11} />
            </Link>
          </div>
        )}
      </div>

      {readiness.alerts && readiness.alerts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          {readiness.alerts.map((a: any, idx: number) => (
            <div
              key={idx}
              className={`px-3 py-2 rounded-xl border text-xs ${
                a.level === "block"
                  ? "bg-white/90 border-red-200 text-red-800"
                  : "bg-white/90 border-blue-200 text-blue-900"
              }`}
            >
              <p className="font-bold">{a.title}</p>
              <p className="text-[11px] opacity-85 mt-0.5">{a.detail}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
