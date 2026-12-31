"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { GmailIcon } from "@/components/icons/GmailIcon";
import { useToast } from "@/components/providers/ToastProvider";
import { invalidateClientCache } from "@/lib/client-cache";
import { canShowHandoverGmailButton, HandoverGmailViewer } from "@/lib/handover-email";

export const HANDOVER_EMAIL_BROADCAST_CHANNEL = "leon-handover-email";
export const HANDOVER_EMAIL_STORAGE_KEY = "leon:handover-email-sync";

export interface HandoverGmailSentUpdate {
  contractId: string;
  handoverEmailSent: boolean;
  handoverEmailSentAt?: string;
  handoverEmailSentTo?: string;
  handoverEmailSentByRole?: string;
  handoverEmailSentBy?: string;
}

function broadcastHandoverEmailSent(update: HandoverGmailSentUpdate) {
  if (typeof window === "undefined") return;
  invalidateClientCache("contracts");
  const payload = { ...update, ts: Date.now() };
  try {
    if ("BroadcastChannel" in window) {
      const ch = new BroadcastChannel(HANDOVER_EMAIL_BROADCAST_CHANNEL);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Non-fatal
  }
  try {
    window.localStorage.setItem(HANDOVER_EMAIL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Non-fatal
  }
}

interface HandoverGmailButtonProps {
  contract: any;
  variant?: "icon" | "pill" | "menu";
  isDriver?: boolean;
  viewer?: HandoverGmailViewer;
  onSent?: (update: HandoverGmailSentUpdate) => void;
  className?: string;
  iconSize?: number;
}

export function HandoverGmailButton({
  contract,
  variant = "icon",
  isDriver = false,
  viewer,
  onSent,
  className = "",
  iconSize,
}: HandoverGmailButtonProps) {
  const toast = useToast();
  const { data: session } = useSession();
  const [isSending, setIsSending] = useState(false);

  const sessionRole = String((session?.user as any)?.role || "").toLowerCase();
  const resolvedViewer: HandoverGmailViewer | undefined =
    viewer ||
    (isDriver || sessionRole === "driver"
      ? {
          role: "driver",
          userId: String((session?.user as any)?.id || ""),
          userName: session?.user?.name || "",
        }
      : undefined);

  if (!canShowHandoverGmailButton(contract, resolvedViewer)) {
    return null;
  }

  const targetId = String(contract?._id || contract?.id || "");
  if (!targetId) return null;

  const isAlreadySent = Boolean(contract?.handoverEmailSent || contract?.handoverEmailSentAt);
  const resolvedIconSize = iconSize ?? (variant === "pill" ? 15 : 14);
  const sentByDriverLabel =
    !isDriver && contract?.handoverEmailSentByRole === "driver"
      ? ` by Driver${contract?.handoverEmailSentBy ? ` (${contract.handoverEmailSentBy})` : ""}`
      : "";

  const tooltip = isAlreadySent
    ? `Handover PDF already sent${sentByDriverLabel}${
        !isDriver && contract?.handoverEmailSentTo ? ` to ${contract.handoverEmailSentTo}` : ""
      } — edit contract to re-enable (تم الإرسال مسبقاً — عدّل العقد لإعادة التفعيل)`
    : "Send Handover PDF via Gmail (إرسال إشعار التسليم وعقد PDF عبر Gmail)";

  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (isAlreadySent || isSending) return;

    try {
      setIsSending(true);
      const res = await fetch(`/api/contracts/${targetId}/send-handover-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const resData = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (res.status === 409 && resData?.alreadySent) {
          const alreadyUpdate: HandoverGmailSentUpdate = {
            contractId: targetId,
            handoverEmailSent: true,
            handoverEmailSentAt: resData?.handoverEmailSentAt || new Date().toISOString(),
            handoverEmailSentByRole: resData?.handoverEmailSentByRole || "",
            handoverEmailSentBy: isDriver ? "" : resData?.handoverEmailSentBy || "",
          };
          broadcastHandoverEmailSent(alreadyUpdate);
          onSent?.(alreadyUpdate);
        }
        throw new Error(resData?.error || "Failed to send handover PDF via Gmail");
      }

      const sentUpdate: HandoverGmailSentUpdate = {
        contractId: targetId,
        handoverEmailSent: true,
        handoverEmailSentAt: resData?.handoverEmailSentAt || new Date().toISOString(),
        handoverEmailSentTo: isDriver ? "" : resData?.handoverEmailSentTo || "",
        handoverEmailSentByRole: resData?.handoverEmailSentByRole || (isDriver ? "driver" : "admin"),
        handoverEmailSentBy: isDriver ? "" : resData?.handoverEmailSentBy || "",
      };

      broadcastHandoverEmailSent(sentUpdate);
      onSent?.(sentUpdate);
      toast.success(
        !isDriver && resData?.emailSentTo
          ? `Contract PDF sent via Gmail to ${resData.emailSentTo} (تم إرسال العقد عبر Gmail)`
          : !isDriver && resData?.handoverEmailSentTo
          ? `Contract PDF sent via Gmail to ${resData.handoverEmailSentTo} (تم إرسال العقد عبر Gmail)`
          : "Contract PDF sent to client via Gmail (تم إرسال العقد عبر Gmail للعميل)"
      );
    } catch (err: any) {
      toast.error(err?.message || "Failed to send handover PDF via Gmail");
    } finally {
      setIsSending(false);
    }
  };

  if (variant === "menu") {
    return (
      <button
        type="button"
        disabled={isAlreadySent || isSending}
        aria-disabled={isAlreadySent || isSending}
        onClick={handleClick}
        title={tooltip}
        className={`w-full px-3 py-2 text-left text-xs font-medium flex items-center gap-2.5 transition-colors ${
          isAlreadySent
            ? "text-text-muted opacity-55 cursor-not-allowed bg-gray-50/50"
            : isSending
            ? "text-text-primary opacity-75 cursor-wait"
            : "text-text-primary hover:bg-gray-50 cursor-pointer"
        } ${className}`}
      >
        {isSending ? (
          <Loader2 size={resolvedIconSize} className="animate-spin text-brand shrink-0" />
        ) : (
          <GmailIcon size={resolvedIconSize} className={`shrink-0 ${isAlreadySent ? "grayscale opacity-60" : ""}`} />
        )}
        <span className="truncate">
          {isAlreadySent ? "Gmail Sent" : isSending ? "Sending Gmail..." : "Send Handover Gmail"}
        </span>
      </button>
    );
  }

  if (variant === "pill") {
    return (
      <button
        type="button"
        disabled={isAlreadySent || isSending}
        aria-disabled={isAlreadySent || isSending}
        onClick={handleClick}
        title={tooltip}
        className={`flex-1 sm:flex-none px-3.5 py-2.5 min-h-[40px] sm:min-h-[38px] border text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-2xs flex items-center justify-center gap-1.5 ${
          isAlreadySent
            ? "bg-gray-100 text-text-muted border-border opacity-55 grayscale cursor-not-allowed"
            : isSending
            ? "bg-white text-text-primary border-border opacity-75 cursor-wait"
            : "bg-white hover:bg-red-50/70 active:scale-[0.98] text-text-primary border-border hover:border-red-200 cursor-pointer"
        } ${className}`}
      >
        {isSending ? (
          <Loader2 size={resolvedIconSize} className="animate-spin text-brand shrink-0" />
        ) : (
          <GmailIcon size={resolvedIconSize} className="shrink-0" />
        )}
        <span>
          {isAlreadySent ? "Gmail Sent" : isSending ? "Sending..." : "Send Gmail"}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={isAlreadySent || isSending}
      aria-disabled={isAlreadySent || isSending}
      title={tooltip}
      onClick={handleClick}
      className={`p-1 sm:p-1.5 rounded-md sm:rounded-lg transition-all inline-flex items-center justify-center shrink-0 ${
        isAlreadySent
          ? "opacity-40 grayscale cursor-not-allowed bg-gray-100 text-text-muted"
          : isSending
          ? "opacity-75 cursor-wait bg-brand/10"
          : "hover:bg-red-50 active:scale-95 cursor-pointer"
      } ${className}`}
    >
      {isSending ? (
        <Loader2 size={resolvedIconSize} className="animate-spin text-brand" />
      ) : (
        <GmailIcon size={resolvedIconSize} />
      )}
    </button>
  );
}
