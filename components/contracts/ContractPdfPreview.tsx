"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, Maximize2, Minimize2, ShieldCheck } from "lucide-react";
import OfficialContractDocument from "@/components/contracts/OfficialContractDocument";

const A4_LOGICAL_WIDTH_PX = 794;

export interface ContractPdfPreviewProps {
  contract: any;
  isConfirmed: boolean;
  onConfirmedChange: (confirmed: boolean) => void;
  title?: string;
  subtitle?: string;
  badgeText?: string;
  hideClientContact?: boolean;
  confirmLabel?: string;
  confirmHint?: string;
}

/**
 * Mobile-responsive PDF viewer wrapper for `OfficialContractDocument`.
 * Scales the fixed A4 layout proportionally on narrow mobile viewports (with 100% zoom toggle)
 * and renders a mandatory confirmation card before the driver finalizes creation or handover.
 */
export default function ContractPdfPreview({
  contract,
  isConfirmed,
  onConfirmedChange,
  title = "Official PDF Contract Preview (معاينة عقد الإيجار PDF)",
  subtitle = "Review every field on both pages with the customer before confirming and finishing.",
  badgeText = "2 Pages • A4 PDF Layout",
  hideClientContact = true,
  confirmLabel = "I reviewed the PDF contract and confirm all information is correct",
  confirmHint = "أؤكد أنني راجعت عقد الإيجار PDF مع العميل وأن جميع البيانات والمبالغ والتواقيع صحيحة",
}: ContractPdfPreviewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [zoomMode, setZoomMode] = useState<"fit" | "actual">("fit");
  const [containerWidth, setContainerWidth] = useState<number>(A4_LOGICAL_WIDTH_PX);
  const [contentHeight, setContentHeight] = useState<number>(0);

  useEffect(() => {
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;

    const measureWidth = () => {
      const w = viewportEl.clientWidth;
      if (w > 0) setContainerWidth(w);
    };
    measureWidth();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measureWidth());
    observer.observe(viewportEl);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const contentEl = contentRef.current;
    if (!contentEl) return;

    const measureHeight = () => {
      const h = contentEl.scrollHeight || contentEl.offsetHeight;
      if (h > 0) setContentHeight(h);
    };
    measureHeight();

    const timer = setTimeout(measureHeight, 200);
    if (typeof ResizeObserver === "undefined") {
      return () => clearTimeout(timer);
    }
    const observer = new ResizeObserver(() => measureHeight());
    observer.observe(contentEl);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [contract, zoomMode]);

  const availableFitWidth = Math.max(240, containerWidth - 16);
  const scale = zoomMode === "fit" ? Math.min(1, availableFitWidth / A4_LOGICAL_WIDTH_PX) : 1;

  const jumpToPage = (pageNum: 1 | 2) => {
    const root = contentRef.current;
    if (!root) return;
    const target = root.querySelector(pageNum === 1 ? "#contract-page-1" : "#contract-page-2");
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 animate-fade-in-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
            <FileText size={18} className="text-brand shrink-0" />
            <span>{title}</span>
          </h2>
          <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 self-start sm:self-auto px-2.5 py-1 rounded-full bg-brand/10 text-brand border border-brand/20 text-[11px] font-bold shrink-0">
          {badgeText}
        </span>
      </div>

      {/* PDF Viewer Frame */}
      <div className="rounded-2xl border border-slate-300 overflow-hidden shadow-sm bg-slate-200/80">
        {/* PDF Viewer Toolbar */}
        <div className="bg-slate-900 text-white px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-red-600 text-[10px] font-black tracking-wider uppercase shrink-0">
              PDF
            </span>
            <span className="text-xs font-semibold text-slate-100 truncate">
              Leon Car Rental Agreement
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => jumpToPage(1)}
              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              Page 1
            </button>
            <button
              type="button"
              onClick={() => jumpToPage(2)}
              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              Page 2
            </button>
            <button
              type="button"
              onClick={() => setZoomMode((prev) => (prev === "fit" ? "actual" : "fit"))}
              className="px-2.5 py-1 rounded-lg bg-brand hover:bg-brand-dark text-[11px] font-bold text-white flex items-center gap-1 transition-colors cursor-pointer"
              title={zoomMode === "fit" ? "Switch to 100% full-size view" : "Fit A4 page to screen width"}
            >
              {zoomMode === "fit" ? (
                <>
                  <Maximize2 size={12} />
                  <span>100% Zoom</span>
                </>
              ) : (
                <>
                  <Minimize2 size={12} />
                  <span>Fit Screen</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Scrollable PDF Document Viewport */}
        <div
          ref={viewportRef}
          className={`p-2 sm:p-4 max-h-[68vh] overflow-y-auto ${
            zoomMode === "actual" ? "overflow-x-auto" : "overflow-x-hidden"
          }`}
        >
          <div
            style={{
              width: Math.round(A4_LOGICAL_WIDTH_PX * scale),
              height: contentHeight > 0 ? Math.ceil(contentHeight * scale) : "auto",
            }}
            className="mx-auto relative overflow-hidden"
          >
            <div
              ref={contentRef}
              style={{
                width: A4_LOGICAL_WIDTH_PX,
                transform: scale < 1 ? `scale(${scale})` : undefined,
                transformOrigin: "top left",
              }}
              className="font-sans text-[10px] leading-normal text-gray-900 select-text"
            >
              <OfficialContractDocument
                contract={contract}
                hideClientContact={hideClientContact}
                isPreview={true}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Checklist Banner */}
      <label
        id="contract-preview-confirm-box"
        className={`flex items-start gap-3 p-3.5 sm:p-4 rounded-xl border-2 cursor-pointer transition-all ${
          isConfirmed
            ? "bg-emerald-50/90 border-emerald-500 shadow-xs"
            : "bg-amber-50/90 border-amber-300 hover:border-amber-400"
        }`}
      >
        <input
          type="checkbox"
          checked={isConfirmed}
          onChange={(e) => onConfirmedChange(e.target.checked)}
          className="mt-0.5 w-5 h-5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
        />
        <div className="flex-1 min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-text-primary">
            {isConfirmed ? (
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            ) : (
              <ShieldCheck size={16} className="text-amber-600 shrink-0" />
            )}
            <span>{confirmLabel}</span>
          </div>
          <p className="text-[11px] sm:text-xs font-medium text-text-secondary" dir="rtl">
            {confirmHint}
          </p>
        </div>
      </label>
    </div>
  );
}
