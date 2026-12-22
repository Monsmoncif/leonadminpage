"use client";

import { useEffect, useState } from "react";
import { ShieldCheck, CheckCircle2, AlertCircle, Save, KeyRound, Loader2 } from "lucide-react";

const RULE_MODES = [
  { id: "AtCost", label: "At Cost (Exact Gov Fee)" },
  { id: "CostPlusFee", label: "Cost + Admin Fee (5% VAT on Fee)" },
  { id: "Fixed", label: "Fixed Rate" },
];

export default function FinanceSettingsTab() {
  const [settings, setSettings] = useState<any>(null);
  const [integrations, setIntegrations] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    fetch("/api/settings/finance", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setSettings(d.settings || null);
        setIntegrations(d.integrations || null);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedMsg("");
    try {
      const res = await fetch("/api/settings/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setSettings(json.settings);
        setIntegrations(json.integrations);
        setSavedMsg("Finance settings saved successfully.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="bg-card rounded-2xl border border-border p-8 text-xs text-text-muted flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading Finance & UAE API settings...
      </div>
    );
  }

  const updateRule = (key: "salikRule" | "darbRule" | "finesRule" | "parkingRule", patch: Record<string, any>) => {
    setSettings((prev: any) => ({
      ...prev,
      [key]: { ...(prev[key] || {}), ...patch },
    }));
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-6">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div>
            <h2 className="text-base font-bold text-text-primary">Company TRN, UAE VAT & Toll Pricing Rules</h2>
            <p className="text-xs text-text-muted mt-0.5">
              Controls Tax Invoices, automatic Salik/Darb markup rules, and MIT card billing behavior.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save size={14} /> {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>

        {savedMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 size={15} /> {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">Legal Company Name</label>
            <input
              value={settings.companyName || ""}
              onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
              className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">UAE Tax Registration Number (TRN - 15 digits)</label>
            <input
              value={settings.companyTrn || ""}
              onChange={(e) => setSettings({ ...settings, companyTrn: e.target.value })}
              placeholder="e.g., 100456789012345"
              className="w-full h-9 px-3 text-sm font-mono border border-border rounded-xl bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">Registered Address</label>
            <input
              value={settings.companyAddress || ""}
              onChange={(e) => setSettings({ ...settings, companyAddress: e.target.value })}
              className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">VAT Rate (%)</label>
              <input
                type="number"
                step="0.5"
                value={settings.vatRate ?? 5}
                onChange={(e) => setSettings({ ...settings, vatRate: Number(e.target.value) })}
                className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-primary mb-1">Knowledge Fee (AED)</label>
              <input
                type="number"
                value={settings.knowledgeFeeAmount ?? 20}
                onChange={(e) => setSettings({ ...settings, knowledgeFeeAmount: Number(e.target.value) })}
                className="w-full h-9 px-3 text-sm border border-border rounded-xl bg-white"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-1">
          <label className="flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={settings.vatEnabled !== false}
              onChange={(e) => setSettings({ ...settings, vatEnabled: e.target.checked })}
            />
            Enable UAE 5% VAT on Rental &amp; Admin Fees
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoNotifyCustomerBeforeCharge !== false}
              onChange={(e) => setSettings({ ...settings, autoNotifyCustomerBeforeCharge: e.target.checked })}
            />
            Auto-Notify Customer Before Saved Card Charge
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoSyncEnabled !== false}
              onChange={(e) => setSettings({ ...settings, autoSyncEnabled: e.target.checked })}
            />
            Auto-Sync RTA TARS API in Background
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold text-text-primary cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.autoInvoiceOnSync)}
              onChange={(e) => setSettings({ ...settings, autoInvoiceOnSync: e.target.checked })}
            />
            Auto-Invoice &amp; Notify Customer When Live Sync Matches a Fine
          </label>
        </div>

        {/* RTA TARS Branch & Employee Identifiers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border">
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">
              RTA TARS Branch Code <span className="text-text-muted font-normal">(Optional)</span>
            </label>
            <input
              value={settings.rtaTarsBranchCode || ""}
              onChange={(e) => setSettings({ ...settings, rtaTarsBranchCode: e.target.value })}
              placeholder="Provided by RTA after TARS onboarding"
              className="w-full h-9 px-3 text-sm font-mono border border-border rounded-xl bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-primary mb-1">
              RTA TARS Employee DID <span className="text-text-muted font-normal">(Optional)</span>
            </label>
            <input
              value={settings.rtaTarsEmployeeDid || ""}
              onChange={(e) => setSettings({ ...settings, rtaTarsEmployeeDid: e.target.value })}
              placeholder="Authorized RTA employee DID"
              className="w-full h-9 px-3 text-sm font-mono border border-border rounded-xl bg-white"
            />
          </div>
        </div>

        {/* Tolls & Fines Rules */}
        <div className="space-y-3 pt-2 border-t border-border">
          <h3 className="text-xs font-bold uppercase text-text-muted">Authority Fee & Markup Rules</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { key: "salikRule" as const, title: "Salik Tolls (Dubai)" },
              { key: "darbRule" as const, title: "Darb Tolls (Abu Dhabi)" },
              { key: "finesRule" as const, title: "RTA & Police Traffic Fines" },
              { key: "parkingRule" as const, title: "Parkin / Mawaqif Parking" },
            ].map((item) => {
              const rule = settings[item.key] || { mode: "AtCost", fixedOrAdminFee: 0, applyVatOnFee: true };
              return (
                <div key={item.key} className="p-3.5 rounded-xl border border-border bg-zinc-50/60 space-y-2">
                  <div className="text-xs font-bold text-zinc-900">{item.title}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={rule.mode}
                      onChange={(e) => updateRule(item.key, { mode: e.target.value })}
                      className="h-8 px-2 text-xs border border-zinc-200 rounded-lg bg-white"
                    >
                      {RULE_MODES.map((m) => (
                        <option key={m.id} value={m.id}>{m.label}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="0.5"
                      value={rule.fixedOrAdminFee ?? 0}
                      onChange={(e) => updateRule(item.key, { fixedOrAdminFee: Number(e.target.value) })}
                      placeholder="Fee AED"
                      className="h-8 px-2.5 text-xs border border-zinc-200 rounded-lg bg-white"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rule.applyVatOnFee)}
                      onChange={(e) => updateRule(item.key, { applyVatOnFee: e.target.checked })}
                    />
                    Apply 5% VAT on service/admin fee
                  </label>
                </div>
              );
            })}
          </div>
        </div>
      </form>

      {/* Integration Connections Status */}
      <div className="bg-card rounded-2xl border border-border p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-red-600" />
          <div>
            <h3 className="text-base font-bold text-text-primary">API Integration Status (Environment Keys)</h3>
            <p className="text-xs text-text-muted">
              Add keys inside `.env` (or server environment) and restart to activate live API connections. Direct Excel (.xlsx/.xls) &amp; CSV auto-import works immediately for Salik, Darb, RTA, and Dubai Police.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(integrations?.connections || []).map((c: any) => (
            <div key={c.key} className="p-4 rounded-xl border border-border bg-white space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-zinc-900">{c.provider}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  {c.excelImportActive && !c.connected && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                      <CheckCircle2 size={11} /> Excel/CSV Active
                    </span>
                  )}
                  {c.connected ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                      <ShieldCheck size={11} /> Live API
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[10px] font-bold">
                      <AlertCircle size={11} /> {c.key === "salik" ? "API Optional" : "Ready for Keys"}
                    </span>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-zinc-500">{c.description}</p>
              <div className="text-[10px] font-mono text-zinc-600 bg-zinc-50 border border-zinc-100 rounded p-2 break-all">
                Env: {(c.requiredEnvVars || []).join(", ")}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
