export interface IntegrationConnectionStatus {
  provider: string;
  key: string;
  connected: boolean;
  mode: "live" | "ready_for_keys";
  excelImportActive?: boolean;
  description: string;
  requiredEnvVars: string[];
}

/**
 * Reports safe, secret-free configuration status for Payment Gateway and UAE Gov Integrations.
 */
export function getIntegrationStatusSummary(): {
  stripeConfigured: boolean;
  stripeWebhookConfigured: boolean;
  connections: IntegrationConnectionStatus[];
} {
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  const stripeWebhookConfigured = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());

  const connections: IntegrationConnectionStatus[] = [
    {
      provider: "Stripe UAE (Cards, 3DS & MIT Auto-Charge)",
      key: "stripe",
      connected: stripeConfigured,
      mode: stripeConfigured ? "live" : "ready_for_keys",
      description: "Save card tokens at handover (3DS) and auto-charge post-rental Salik/fines or generate Payment Links.",
      requiredEnvVars: ["STRIPE_SECRET_KEY", "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "STRIPE_WEBHOOK_SECRET"],
    },
    {
      provider: "RTA TARS (Contracts & RTA Fines)",
      key: "rta_tars",
      connected: Boolean(process.env.RTA_TARS_API_KEY?.trim() && process.env.RTA_TARS_CLIENT_ID?.trim()),
      mode: Boolean(process.env.RTA_TARS_API_KEY?.trim()) ? "live" : "ready_for_keys",
      excelImportActive: true,
      description: "Official Dubai RTA API (apply via tars.rta.ae / tars.support@rta.ae). Direct Excel/CSV fine import is active now.",
      requiredEnvVars: ["RTA_TARS_BASE_URL", "RTA_TARS_CLIENT_ID", "RTA_TARS_API_KEY"],
    },
    {
      provider: "Salik Business Portal (Dubai Tolls)",
      key: "salik",
      connected: Boolean(process.env.SALIK_API_KEY?.trim() || process.env.SALIK_ACCOUNT_TOKEN?.trim()),
      mode: Boolean(process.env.SALIK_API_KEY?.trim() || process.env.SALIK_ACCOUNT_TOKEN?.trim()) ? "live" : "ready_for_keys",
      excelImportActive: true,
      description: "Salik does not currently offer a public REST API. Official Excel (.xlsx/.xls) & CSV auto-import with gate & plate detection is active now.",
      requiredEnvVars: ["SALIK_API_BASE_URL", "SALIK_API_KEY", "SALIK_ACCOUNT_ID"],
    },
    {
      provider: "Darb Toll Portal (ITC Abu Dhabi)",
      key: "darb",
      connected: Boolean(process.env.DARB_API_KEY?.trim()),
      mode: Boolean(process.env.DARB_API_KEY?.trim()) ? "live" : "ready_for_keys",
      excelImportActive: true,
      description: "Abu Dhabi Darb bridge crossing sync. Official Excel (.xlsx/.xls) & CSV auto-import is active now.",
      requiredEnvVars: ["DARB_API_BASE_URL", "DARB_API_KEY", "DARB_ESTABLISHMENT_CODE"],
    },
    {
      provider: "Dubai Police / EVG Traffic Fines",
      key: "dubai_police",
      connected: Boolean(process.env.DUBAI_POLICE_API_KEY?.trim()),
      mode: Boolean(process.env.DUBAI_POLICE_API_KEY?.trim()) ? "live" : "ready_for_keys",
      excelImportActive: true,
      description: "Dubai & Federal traffic violation sync. Official Excel (.xlsx/.xls) & CSV auto-import is active now.",
      requiredEnvVars: ["DUBAI_POLICE_API_BASE_URL", "DUBAI_POLICE_API_KEY", "TRAFFIC_FILE_NUMBER"],
    },
    {
      provider: "QuickBooks Online Accounting",
      key: "quickbooks",
      connected: Boolean(process.env.QUICKBOOKS_CLIENT_ID?.trim() && process.env.QUICKBOOKS_REFRESH_TOKEN?.trim()),
      mode: Boolean(process.env.QUICKBOOKS_CLIENT_ID?.trim() && process.env.QUICKBOOKS_REFRESH_TOKEN?.trim()) ? "live" : "ready_for_keys",
      description: "Optional ledger & VAT journal export to QuickBooks Online.",
      requiredEnvVars: ["QUICKBOOKS_CLIENT_ID", "QUICKBOOKS_CLIENT_SECRET", "QUICKBOOKS_REALM_ID", "QUICKBOOKS_REFRESH_TOKEN"],
    },
  ];

  return { stripeConfigured, stripeWebhookConfigured, connections };
}

function encodeFormBody(entries: Record<string, string | number | undefined | null>): string {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(entries)) {
    if (v !== undefined && v !== null && String(v) !== "") {
      params.append(k, String(v));
    }
  }
  return params.toString();
}

async function stripeRequest(path: string, body?: Record<string, string | number | undefined | null>, method: "POST" | "GET" = "POST") {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("Stripe is not configured yet (missing STRIPE_SECRET_KEY in environment).");
  }
  const url = `https://api.stripe.com/v1${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    ...(method === "POST" && body ? { body: encodeFormBody(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || `Stripe API error (${res.status})`;
    const err = new Error(errMsg) as Error & { code?: string; declineCode?: string };
    err.code = data?.error?.code;
    err.declineCode = data?.error?.decline_code;
    throw err;
  }
  return data;
}

export async function createCardAuthorizationSession(params: {
  clientName: string;
  clientEmail?: string;
  clientId: string;
  contractId?: string;
  existingGatewayCustomerId?: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<{
  liveGateway: boolean;
  sessionId?: string;
  checkoutUrl?: string;
  gatewayCustomerId?: string;
}> {
  if (!process.env.STRIPE_SECRET_KEY?.trim()) {
    return { liveGateway: false };
  }

  let customerId = params.existingGatewayCustomerId || "";
  if (!customerId) {
    const customer = await stripeRequest("/customers", {
      name: params.clientName,
      email: params.clientEmail || undefined,
      "metadata[leonClientId]": params.clientId,
    });
    customerId = customer.id;
  }

  const session = await stripeRequest("/checkout/sessions", {
    mode: "setup",
    customer: customerId,
    "payment_method_types[0]": "card",
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    "metadata[leonClientId]": params.clientId,
    "metadata[leonContractId]": params.contractId || "",
  });

  return {
    liveGateway: true,
    sessionId: session.id,
    checkoutUrl: session.url,
    gatewayCustomerId: customerId,
  };
}

export async function retrieveStripeSetupPaymentMethod(sessionId: string) {
  const session = await stripeRequest(`/checkout/sessions/${encodeURIComponent(sessionId)}`, undefined, "GET");
  if (!session.setup_intent) {
    throw new Error("Stripe Checkout Session did not create a SetupIntent.");
  }
  const setupIntent = await stripeRequest(`/setup_intents/${encodeURIComponent(session.setup_intent)}`, undefined, "GET");
  const pmId = setupIntent.payment_method;
  if (!pmId) {
    throw new Error("No payment method found on SetupIntent.");
  }
  const pm = await stripeRequest(`/payment_methods/${encodeURIComponent(pmId)}`, undefined, "GET");
  return {
    gatewayCustomerId: String(session.customer || setupIntent.customer || ""),
    paymentMethodToken: String(pm.id),
    mandateId: String(setupIntent.mandate || ""),
    brand: String(pm.card?.brand || "Card"),
    last4: String(pm.card?.last4 || "0000"),
    expMonth: Number(pm.card?.exp_month || 12),
    expYear: Number(pm.card?.exp_year || new Date().getFullYear() + 2),
  };
}

export async function createGatewayPaymentCheckout(params: {
  invoiceNumber: string;
  amountAed: number;
  customerEmail?: string;
  gatewayCustomerId?: string;
  invoiceId: string;
  successUrl: string;
  cancelUrl: string;
}): Promise<{ liveGateway: boolean; sessionId?: string; checkoutUrl?: string }> {
  if (!process.env.STRIPE_SECRET_KEY?.trim()) {
    return { liveGateway: false };
  }
  const amountFils = Math.max(200, Math.round(Number(params.amountAed) * 100)); // Stripe AED min ~2 AED
  const session = await stripeRequest("/checkout/sessions", {
    mode: "payment",
    ...(params.gatewayCustomerId ? { customer: params.gatewayCustomerId } : {}),
    ...(!params.gatewayCustomerId && params.customerEmail ? { customer_email: params.customerEmail } : {}),
    "line_items[0][price_data][currency]": "aed",
    "line_items[0][price_data][unit_amount]": amountFils,
    "line_items[0][price_data][product_data][name]": `Leon Car Rental Invoice ${params.invoiceNumber}`,
    "line_items[0][quantity]": 1,
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    "metadata[leonInvoiceId]": params.invoiceId,
    "metadata[leonInvoiceNumber]": params.invoiceNumber,
  });

  return {
    liveGateway: true,
    sessionId: session.id,
    checkoutUrl: session.url,
  };
}

export interface AutoChargeResult {
  status: "Approved" | "Declined" | "ManualReview";
  liveGateway: boolean;
  chargeId?: string;
  reason?: string;
}

/**
 * Executes an off-session MIT charge using a saved card token via Stripe REST API
 * (or controlled sandbox test mode when STRIPE_SECRET_KEY is not configured yet).
 */
export async function chargeOffSessionSavedCard(params: {
  token: string;
  gatewayCustomerId?: string;
  amountAed: number;
  description: string;
  invoiceId: string;
  simulateOutcome?: "approved" | "declined";
}): Promise<AutoChargeResult> {
  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
  const amountFils = Math.round(Number(params.amountAed) * 100);
  if (amountFils <= 0) {
    return { status: "ManualReview", liveGateway: hasStripe, reason: "Charge amount must be positive." };
  }

  if (!hasStripe) {
    if (params.simulateOutcome === "approved" && params.token) {
      return {
        status: "Approved",
        liveGateway: false,
        chargeId: `SIM_CH_${Date.now()}`,
      };
    }
    if (params.simulateOutcome === "declined") {
      return {
        status: "Declined",
        liveGateway: false,
        reason: "Simulated bank decline (sandbox mode — connect STRIPE_SECRET_KEY for live bank processing).",
      };
    }
    return {
      status: "ManualReview",
      liveGateway: false,
      reason: "Stripe payment gateway is not connected yet (missing STRIPE_SECRET_KEY). Generate Payment Link instead.",
    };
  }

  try {
    const pi = await stripeRequest("/payment_intents", {
      amount: amountFils,
      currency: "aed",
      customer: params.gatewayCustomerId || undefined,
      payment_method: params.token,
      off_session: "true",
      confirm: "true",
      description: params.description,
      "metadata[leonInvoiceId]": params.invoiceId,
    });

    if (pi.status === "succeeded") {
      return {
        status: "Approved",
        liveGateway: true,
        chargeId: String(pi.latest_charge || pi.id),
      };
    }

    return {
      status: "Declined",
      liveGateway: true,
      reason: `Bank returned status "${pi.status}" (requires customer action or payment link).`,
    };
  } catch (err: any) {
    return {
      status: "Declined",
      liveGateway: true,
      reason: err?.message || "Card declined by issuing bank.",
    };
  }
}
