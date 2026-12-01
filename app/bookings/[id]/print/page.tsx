"use client";

import { use, useEffect, useState } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import OfficialContractDocument from "@/components/contracts/OfficialContractDocument";

export default function PrintContractPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const id = resolvedParams.id;

  const [contract, setContract] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/contracts/${id}?t=${Date.now()}`, { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load contract details");
        return res.json();
      })
      .then(async (data) => {
        // Guarantee freshest populated client directly from database
        const clientIdStr = data?.clientId
          ? typeof data.clientId === "object"
            ? data.clientId._id || data.clientId.id
            : data.clientId
          : null;
        if (clientIdStr && typeof clientIdStr === "string" && clientIdStr.length > 5) {
          try {
            const clientRes = await fetch(`/api/clients/${clientIdStr}?t=${Date.now()}`, { cache: "no-store" });
            if (clientRes.ok) {
              const fullClient = await clientRes.json();
              data.clientId = { ...(typeof data.clientId === "object" ? data.clientId : {}), ...fullClient };
            }
          } catch (cErr) {
            console.warn("Could not fetch fresh client:", cErr);
          }
        }
        // Guarantee freshest populated unit directly from database
        const unitIdStr = data?.unitId
          ? typeof data.unitId === "object"
            ? data.unitId._id || data.unitId.id
            : data.unitId
          : null;
        if (unitIdStr && typeof unitIdStr === "string" && unitIdStr.length > 5) {
          try {
            const unitRes = await fetch(`/api/units/${unitIdStr}?t=${Date.now()}`, { cache: "no-store" });
            if (unitRes.ok) {
              const fullUnit = await unitRes.json();
              data.unitId = { ...(typeof data.unitId === "object" ? data.unitId : {}), ...fullUnit };
            }
          } catch (uErr) {
            console.warn("Could not fetch fresh unit:", uErr);
          }
        }
        setContract(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setError(err.message);
        setLoading(false);
      });
  }, [id]);

  useEffect(() => {
    if (contract) {
      const isHandedOver = Boolean(
        contract.deliveryStatus === "Delivered" ||
          contract.status === "Active" ||
          contract.status === "Completed"
      );

      const contractNum = contract.contractNumber
        ? String(contract.contractNumber)
        : contract._id
          ? contract._id.toString().substring(0, 8).toUpperCase()
          : "2240";
      document.title = contractNum;

      if (!isHandedOver) return;

      // Only trigger print dialog if explicitly requested via `?autoprint=1`
      const isAutoPrint = window.location.search.includes("autoprint=1");
      let timer: NodeJS.Timeout | null = null;
      if (isAutoPrint) {
        timer = setTimeout(() => {
          window.print();
        }, 400);
      }

      // Background prefetch the PDF into server memory cache so clicking Download is instant
      // (Skipped when rendered by the server-side PDF generator via ?noprint=1 to avoid recursive PDF generation)
      const isServerRender = window.location.search.includes("noprint=1");
      const prefetchTimer = isServerRender
        ? null
        : setTimeout(() => {
            fetch(`/api/contracts/${id}/pdf?fresh=1&t=${Date.now()}`).catch(() => {});
          }, 500);

      return () => {
        if (timer) clearTimeout(timer);
        if (prefetchTimer) clearTimeout(prefetchTimer);
      };
    }
  }, [contract, id]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
        <Loader2 size={36} className="text-brand animate-spin mb-3" />
        <p className="text-sm font-medium text-text-secondary">Generating print preview...</p>
      </div>
    );
  }

  if (error || !contract) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-border max-w-md mx-auto mt-20">
        <p className="text-red-500 font-bold mb-2">Error Loading Contract</p>
        <p className="text-xs text-text-muted mb-4">{error || "Contract not found"}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-brand text-white rounded-lg text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  // Form serial number
  const serialNo = contract.contractNumber
    ? String(contract.contractNumber)
    : contract._id
      ? contract._id.toString().substring(0, 8).toUpperCase()
      : "2240";

  const handleDownloadPdf = async () => {
    if (isDownloading) return;
    try {
      setIsDownloading(true);
      const res = await fetch(`/api/contracts/${id}/pdf?fresh=1&t=${Date.now()}`);
      if (!res.ok) throw new Error("Failed to load PDF");
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `Contract-${serialNo}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(blobUrl);
      document.body.removeChild(a);
    } catch (err: any) {
      console.error("PDF download failed:", err);
      window.open(`/api/contracts/${id}/pdf?fresh=1&t=${Date.now()}`, "_blank");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      id="contract-print-content"
      className="bg-white min-h-screen font-sans text-[10px] leading-normal text-gray-900 selection:bg-brand/10 print:bg-white print:p-0 p-4 max-w-[210mm] mx-auto"
    >
      {/* CSS print utility styling to force A4 fitting */}
      <style jsx global>{`
        @media print {
          body {
            background: white !important;
            color: black !important;
            padding: 0 !important;
            margin: 0 !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          @page {
            size: A4 portrait;
            margin: 6mm 5mm 6mm 5mm;
          }
          .no-print {
            display: none !important;
          }
          .page-break {
            display: none !important;
          }
          #contract-print-content {
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          #contract-page-1 {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            page-break-after: always !important;
            break-after: page !important;
            min-height: 0 !important;
            box-sizing: border-box !important;
          }
          #contract-page-2 {
            page-break-before: always !important;
            break-before: page !important;
            page-break-inside: auto !important;
            break-inside: auto !important;
            min-height: 0 !important;
            height: auto !important;
            box-sizing: border-box !important;
          }
          .term-row {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Top Banner (Print Button for non-print view) */}
      <div className="no-print mb-4 p-3 bg-brand/5 border border-brand/20 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloading}
            className="px-4 py-2.5 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-75"
          >
            {isDownloading ? (
              <>
                <Loader2 size={15} className="animate-spin text-brand" />
                <span>Preparing PDF...</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
                <span>Download PDF</span>
              </>
            )}
          </button>
          <button
            onClick={() => {
              document.title = serialNo;
              window.print();
            }}
            className="px-5 py-2.5 bg-brand hover:bg-brand-dark text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
              />
            </svg>
            Print / Save as PDF
          </button>
        </div>
      </div>

      <OfficialContractDocument contract={contract} />
    </div>
  );
}
