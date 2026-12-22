"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  ShieldCheck,
  PenTool,
  RotateCcw,
  CreditCard,
  AlertCircle,
  Loader2,
  Calendar,
  MapPin,
  Gauge,
  ArrowRight,
} from "lucide-react";

export default function RemoteSignContractPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedMitConsent, setAcceptedMitConsent] = useState(true);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signedResult, setSignedResult] = useState<any>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/sign/${token}`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(json.error || "Invalid signing link");
        setData(json);
        if (json.contract?.alreadySigned) {
          setSignedResult({
            remoteSignedAt: json.contract.remoteSignedAt,
            paymentLinkUrl: json.payment?.paymentLinkUrl,
            remainingAmount: json.payment?.remainingAmount,
          });
        }
      })
      .catch((e: any) => setError(e.message || "Unable to load agreement"))
      .finally(() => setLoading(false));
  }, [token]);

  const getCoords = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ("touches" in e && e.touches.length > 0) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      };
    }
    const me = e as React.MouseEvent;
    return {
      x: (me.clientX - rect.left) * scaleX,
      y: (me.clientY - rect.top) * scaleY,
    };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    isDrawingRef.current = true;
    const { x, y } = getCoords(e);
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawn(true);
  };

  const endDraw = () => {
    isDrawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasDrawn) {
      setError("Please draw your signature in the signature box first.");
      return;
    }
    if (!acceptedTerms) {
      setError("Please confirm acceptance of the rental agreement terms.");
      return;
    }
    const sigData = canvasRef.current?.toDataURL("image/png") || "";
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/sign/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerSignature: sigData,
          acceptedTerms,
          acceptedMitConsent,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not submit signature");
        return;
      }
      setSignedResult(json);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="flex items-center gap-2.5 text-sm font-semibold text-gray-600">
          <Loader2 className="w-5 h-5 animate-spin text-red-600" />
          Loading rental agreement...
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-red-200 p-8 text-center shadow-sm">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto mb-3" />
          <h1 className="text-lg font-bold text-gray-900">Signing Link Unavailable</h1>
          <p className="text-sm text-gray-600 mt-2">{error}</p>
        </div>
      </div>
    );
  }

  const c = data.contract;
  const comp = data.company;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-gray-100 py-6 sm:py-10 px-3 sm:px-4">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Brand Header */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold mb-2">
              <ShieldCheck size={13} /> Official E-Signature Portal • التوقيع الإلكتروني الرسمي
            </div>
            <h1 className="text-xl font-extrabold text-gray-900">{comp.name}</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {comp.address} {comp.trn ? `• TRN ${comp.trn}` : ""}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-[11px] font-bold uppercase text-gray-400">Agreement No.</p>
            <p className="text-lg font-extrabold text-red-600">#{c.contractNumber}</p>
          </div>
        </div>

        {/* Summary Card */}
        <div className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
            <div>
              <p className="text-[11px] uppercase font-bold text-gray-400">Renter / المستأجر</p>
              <p className="text-base font-bold text-gray-900">{c.customerName}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] uppercase font-bold text-gray-400">Vehicle / المركبة</p>
              <p className="text-base font-bold text-gray-900">
                {c.vehicle}{" "}
                {c.plate && (
                  <span className="ml-1 px-2 py-0.5 rounded bg-gray-100 text-xs font-mono text-gray-700">
                    {c.plate}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <div className="text-gray-500 flex items-center gap-1 font-semibold">
                <Calendar size={13} className="text-blue-600" /> Pick-up • الاستلام
              </div>
              <div className="font-bold text-gray-900 mt-1">{c.startDate}</div>
              <div className="text-gray-600">{c.checkoutTime}</div>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <div className="text-gray-500 flex items-center gap-1 font-semibold">
                <Calendar size={13} className="text-emerald-600" /> Return • الإرجاع
              </div>
              <div className="font-bold text-gray-900 mt-1">{c.endDate}</div>
              <div className="text-gray-600">
                {c.checkinTime} ({c.totalDays} day{c.totalDays > 1 ? "s" : ""})
              </div>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
              <div className="text-gray-500 flex items-center gap-1 font-semibold">
                <MapPin size={13} className="text-red-600" /> Location • الموقع
              </div>
              <div className="font-bold text-gray-900 mt-1 truncate">{c.pickupLocation}</div>
              {c.dailyKmLimit > 0 && (
                <div className="text-gray-600 flex items-center gap-1">
                  <Gauge size={11} /> {c.dailyKmLimit} km/day
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-center">
              <p className="text-[10px] font-bold uppercase text-blue-700">Rental Total</p>
              <p className="text-base font-extrabold text-blue-950 mt-0.5">
                AED {Number(c.totalAmount || 0).toLocaleString()}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 text-center">
              <p className="text-[10px] font-bold uppercase text-gray-600">Refundable Deposit</p>
              <p className="text-base font-extrabold text-gray-900 mt-0.5">
                AED {Number(c.depositAmount || 0).toLocaleString()}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-center">
              <p className="text-[10px] font-bold uppercase text-emerald-700">Advance Paid</p>
              <p className="text-base font-extrabold text-emerald-950 mt-0.5">
                AED {Number(c.advancePayment || 0).toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        {/* Signed Confirmation OR Signature Form */}
        {signedResult ? (
          <div className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-xs text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 size={30} />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-gray-900">
                Agreement Signed Successfully • تم توقيع العقد بنجاح
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Signed digitally on{" "}
                {signedResult.remoteSignedAt
                  ? new Date(signedResult.remoteSignedAt).toLocaleString("en-GB")
                  : "just now"}
                . Our delivery driver has been notified.
              </p>
            </div>

            {signedResult.paymentLinkUrl && Number(signedResult.remainingAmount || 0) > 0 && (
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2.5">
                <p className="text-xs font-bold text-blue-950">
                  Complete Online Payment / Card Authorization (AED{" "}
                  {Number(signedResult.remainingAmount).toLocaleString()} due)
                </p>
                <a
                  href={signedResult.paymentLinkUrl}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold shadow-sm transition-colors"
                >
                  <CreditCard size={16} />
                  <span>Proceed to Secure Payment</span>
                  <ArrowRight size={15} />
                </a>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <PenTool size={16} className="text-red-600" />
              Terms Acceptance &amp; Digital Signature • الموافقة والتوقيع
            </h2>

            <div className="space-y-2.5 text-xs text-gray-700">
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300"
                />
                <span>
                  <strong>I confirm and accept the Leon Car Rental Agreement terms:</strong> I hold a valid driving license, accept full responsibility for traffic fines, Salik/Darb tolls, extra KM charges, and vehicle care during the rental period.{" "}
                  <span className="text-gray-500">
                    (أقر بموافقتي على شروط عقد الإيجار وتحمل مسؤولية المخالفات المرورية ورسوم سالك ودرب خلال فترة الإيجار.)
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/50 border border-blue-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedMitConsent}
                  onChange={(e) => setAcceptedMitConsent(e.target.checked)}
                  className="mt-0.5 rounded border-blue-300"
                />
                <span>
                  <strong>Clause 9 — Post-Rental Tolls &amp; Fines Authorization:</strong> I authorize {comp.name} to notify me and recover verified UAE traffic fines, Salik/Darb tolls, or post-return charges linked to my rental period via my authorized payment method or payment link.
                </span>
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-gray-700">
                  Draw Your Signature Below (وقّع هنا بإصبعك أو الماوس) *
                </label>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="text-xs font-semibold text-gray-500 hover:text-red-600 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={12} /> Clear
                </button>
              </div>
              <div className="rounded-xl border-2 border-dashed border-gray-300 bg-gray-50/50 overflow-hidden touch-none">
                <canvas
                  ref={canvasRef}
                  width={640}
                  height={180}
                  onMouseDown={startDraw}
                  onMouseMove={moveDraw}
                  onMouseUp={endDraw}
                  onMouseLeave={endDraw}
                  onTouchStart={startDraw}
                  onTouchMove={moveDraw}
                  onTouchEnd={endDraw}
                  className="w-full h-[160px] cursor-crosshair block"
                />
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Submitting Signature..." : "Sign Rental Agreement Digitally"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
