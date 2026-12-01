"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, ShieldCheck } from "lucide-react";
import OfficialContractDocument from "@/components/contracts/OfficialContractDocument";

const A4_LOGICAL_WIDTH_PX = 794;

export interface ContractPdfPreviewProps {
  contract: any;
  isConfirmed: boolean;
  onConfirmedChange: (confirmed: boolean) => void;
  title?: string;
  subtitle?: string;
  hideClientContact?: boolean;
  confirmLabel?: string;
  confirmHint?: string;
}

/**
 * Mobile-responsive PDF viewer wrapper for `OfficialContractDocument`.
 * Scales the fixed A4 layout proportionally on narrow mobile viewports
 * and renders a mandatory confirmation card before the driver finalizes creation or handover.
 */
export default function ContractPdfPreview({
  contract,
  isConfirmed,
  onConfirmedChange,
  title = "Official PDF Contract Preview (معاينة عقد الإيجار PDF)",
  subtitle = "Review every field on both pages with the customer before confirming and finishing.",
  hideClientContact = true,
  confirmLabel = "I reviewed the PDF contract and confirm all information is correct",
  confirmHint = "أؤكد أنني راجعت عقد الإيجار PDF مع العميل وأن جميع البيانات والمبالغ والتواقيع صحيحة",
}: ContractPdfPreviewProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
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
  }, [contract]);

  const availableFitWidth = Math.max(240, containerWidth - 16);
  const scale = Math.min(1, availableFitWidth / A4_LOGICAL_WIDTH_PX);

  return (
    <div className="space-y-4 sm:space-y-5 animate-fade-in-up">
      {/* Header */}
      <div>
        <h2 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
          <FileText size={18} className="text-brand shrink-0" />
          <span>{title}</span>
        </h2>
        <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>
      </div>

      {/* PDF Viewer Frame */}
      <div className="rounded-2xl border border-slate-300 overflow-hidden shadow-sm bg-slate-200/80">
        {/* Scrollable PDF Document Viewport */}
        <div
          ref={viewportRef}
          className="p-2 sm:p-4 max-h-[68vh] overflow-y-auto overflow-x-hidden"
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
