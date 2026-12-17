"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { CheckCircle2, CreditCard, Lock, ShieldCheck, AlertCircle } from "lucide-react";

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function PublicPaymentLinkInner() {
  const { token } = useParams<{ token: string }>();
  const searchParams = useSearchParams();
  const [invoice, setInvoice] = useState<any>(null);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);

  const loadInvoice = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/pay/${token}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Unable to load payment link.");
        return;
      }
      setInvoice(data.invoice);
      setStripeConfigured(Boolean(data.stripeConfigured));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    const sessionId = searchParams.get("session_id");
    const paid = searchParams.get("paid");
    if (paid === "1" && sessionId) {
      fetch(`/api/pay/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm_stripe_session", sessionId }),
      }).finally(() => {
        void loadInvoice();
      });
    } else {
      void loadInvoice();
    }
  }, [token, searchParams, loadInvoice]);

  const handlePayNow = async () => {
    setPaying(true);
    try {
      const res = await fetch(`/api/pay/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          stripeConfigured ? { action: "create_checkout" } : { confirmSandboxPayment: true }
        ),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(json.error || "Payment could not start.");
        return;
      }
      if (json.checkoutUrl) {
        window.location.href = json.checkoutUrl;
        return;
      }
      if (json.success) {
        await loadInvoice();
      }
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4 text-sm text-zinc-500">
        Loading secure payment link...
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full p-8 text-center space-y-3 shadow-sm">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h1 className="text-lg font-bold text-zinc-900">Payment Link Unavailable</h1>
          <p className="text-sm text-zinc-500">{error || "Invalid link."}</p>
        </div>
      </div>
    );
  }

  const isPaid = invoice.status === "Paid" || Number(invoice.remainingAmount) <= 0;

  return (
    <div className="min-h-screen bg-zinc-50 py-10 px-4">
      <div className="max-w-xl mx-auto bg-white rounded-2xl border border-zinc-200 shadow-lg overflow-hidden">
        <div className="bg-zinc-950 text-white p-6 flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-widest text-red-400 font-bold">
              {invoice.companyName || "Leon Car Rental L.L.C."}
            </div>
            <h1 className="text-xl font-bold mt-1">Tax Invoice {invoice.invoiceNumber}</h1>
            {invoice.companyTrn && <div className="text-xs text-zinc-400 mt-0.5">TRN: {invoice.companyTrn}</div>}
          </div>
          <Lock className="w-6 h-6 text-zinc-400" />
        </div>

        <div className="p-6 space-y-6">
          <div className="flex justify-between text-sm bg-zinc-50 rounded-xl p-4 border border-zinc-200">
            <div>
              <div className="text-xs text-zinc-500">Billed To</div>
              <div className="font-bold text-zinc-900">{invoice.customerName}</div>
              {invoice.vehicleLabel && <div className="text-xs text-zinc-500 mt-0.5">{invoice.vehicleLabel}</div>}
            </div>
            <div className="text-right">
              <div className="text-xs text-zinc-500">Balance Due</div>
              <div className={`text-xl font-extrabold ${isPaid ? "text-emerald-700" : "text-red-600"}`}>
                {fmtAed(invoice.remainingAmount)}
              </div>
            </div>
          </div>

          <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl overflow-hidden text-xs">
            {(invoice.lineItems || []).map((l: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between px-4 py-3">
                <div>
                  <div className="font-semibold text-zinc-900">{l.description}</div>
                  <div className="text-zinc-400">VAT: {l.vatRate}%</div>
                </div>
                <div className="font-bold text-zinc-900">{fmtAed(l.lineTotal)}</div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 text-xs bg-zinc-50 p-4 rounded-xl border border-zinc-200">
            <div className="flex justify-between">
              <span className="text-zinc-500">Taxable Subtotal & Exempt Charges</span>
              <span className="font-semibold">{fmtAed(invoice.subtotalExclVat)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">UAE VAT (5%)</span>
              <span className="font-semibold">{fmtAed(invoice.vatTotal)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-zinc-900 pt-1 border-t border-zinc-200">
              <span>Invoice Total</span>
              <span>{fmtAed(invoice.totalAmount)}</span>
            </div>
          </div>

          {isPaid ? (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <div className="font-bold text-emerald-900">Invoice Fully Paid — Thank You!</div>
              <p className="text-xs text-emerald-700">Your payment receipt has been sent to your registered email & WhatsApp.</p>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                onClick={handlePayNow}
                disabled={paying}
                className="w-full h-12 rounded-xl bg-red-600 text-white font-bold text-sm hover:bg-red-700 transition-colors flex items-center justify-center gap-2 shadow-md disabled:opacity-50"
              >
                <CreditCard className="w-4 h-4" />
                {paying
                  ? "Processing..."
                  : stripeConfigured
                  ? `Pay Securely by Card (${fmtAed(invoice.remainingAmount)})`
                  : `Confirm Sandbox Test Payment (${fmtAed(invoice.remainingAmount)})`}
              </button>
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                {stripeConfigured
                  ? "3D Secure Checkout powered by Stripe UAE"
                  : "Sandbox Preview Mode — Connect STRIPE_SECRET_KEY for live 3DS bank checkout"}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PublicPaymentLinkPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4 text-sm text-zinc-500">
          Loading secure payment link...
        </div>
      }
    >
      <PublicPaymentLinkInner />
    </Suspense>
  );
}
