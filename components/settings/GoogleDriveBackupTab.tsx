"use client";

import { useEffect, useState } from "react";
import {
  CloudUpload,
  CheckCircle2,
  AlertCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Save,
  Loader2,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";

export default function GoogleDriveBackupTab() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(false);
  const [backup, setBackup] = useState<any>({
    enabled: true,
    folderId: "",
    includeContracts: true,
    includeInvoices: true,
    includeSpreadsheets: true,
  });
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/backup/google-drive", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setConfigured(Boolean(d.configured));
        if (d.backup) setBackup(d.backup);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ googleDriveBackup: backup }),
      });
      if (res.ok) {
        toast.success("Google Drive backup settings saved.");
      } else {
        toast.error("Failed to save backup settings.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRunBackup = async () => {
    setRunning(true);
    try {
      const res = await fetch("/api/backup/google-drive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: backup.folderId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Google Drive backup failed.");
        return;
      }
      toast.success(json.summaryText || "Backup uploaded to Google Drive!");
      await load();
    } finally {
      setRunning(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-card rounded-2xl border border-border p-8 text-xs text-text-muted flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading Google Drive Backup settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Instant Download Backup Card (Works Immediately!) */}
      <div className="bg-card rounded-2xl border border-border p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
              <Download size={18} className="text-emerald-600" />
              Instant Local Backup Archive (Active Now)
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Download your full multi-sheet Excel archive or PDF archives anytime — no external keys required.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <a
            href="/api/backup/export?type=xlsx"
            className="flex items-center gap-3 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet size={18} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-950">Full Excel Workbook (.xlsx)</div>
              <div className="text-[11px] text-emerald-700">All 8 tables (Contracts, Invoices, Fleet...)</div>
            </div>
          </a>

          <a
            href="/api/backup/export?type=contracts_pdf"
            className="flex items-center gap-3 p-3.5 rounded-xl border border-blue-200 bg-blue-50/50 hover:bg-blue-50 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-blue-950">Signed Contracts PDF</div>
              <div className="text-[11px] text-blue-700">Master archive of signed rentals</div>
            </div>
          </a>

          <a
            href="/api/backup/export?type=invoices_pdf"
            className="flex items-center gap-3 p-3.5 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-50 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <FileText size={18} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-red-950">Tax Invoices PDF</div>
              <div className="text-[11px] text-red-700">UAE VAT 5% &amp; TRN invoice register</div>
            </div>
          </a>
        </div>
      </div>

      {/* Google Drive Auto-Sync Configuration */}
      <form onSubmit={handleSave} className="bg-card rounded-2xl border border-border p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                <CloudUpload size={18} className="text-blue-600" />
                Google Drive Automatic Backup
              </h2>
              {configured ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                  <ShieldCheck size={11} /> Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[10px] font-bold">
                  <AlertCircle size={11} /> Ready for Service Account Keys
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              Automatically uploads dated backup folders (`Leon_Backup_YYYY-MM-DD`) to your company Google Drive every 24 hours.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={running || !configured}
              onClick={handleRunBackup}
              className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {running ? <Loader2 size={14} className="animate-spin" /> : <CloudUpload size={14} />}
              {running ? "Uploading..." : "Backup to Drive Now"}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-3.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save size={14} /> {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>

        {backup.lastBackupAt && (
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              <span>
                <strong>Last Backup:</strong> {new Date(backup.lastBackupAt).toLocaleString("en-GB")} —{" "}
                {backup.lastBackupSummary || backup.lastBackupStatus}
              </span>
            </div>
            {backup.lastBackupFolderUrl && (
              <a
                href={backup.lastBackupFolderUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-bold text-emerald-800 hover:underline shrink-0"
              >
                Open Drive Folder <ExternalLink size={12} />
              </a>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-text-primary mb-1">
            Google Drive Target Folder ID
          </label>
          <input
            value={backup.folderId || ""}
            onChange={(e) => setBackup({ ...backup, folderId: e.target.value })}
            placeholder="Paste folder ID from https://drive.google.com/drive/folders/<FOLDER_ID>"
            className="w-full h-9 px-3 text-xs font-mono border border-border rounded-xl bg-white"
          />
          <p className="text-[11px] text-text-muted mt-1">
            Share that Google Drive folder with your Service Account email (`GOOGLE_DRIVE_CLIENT_EMAIL`) as Editor.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {[
            { key: "enabled", title: "Enable Daily Auto-Backup (Every 24h)", desc: "Runs automatically in the background via server scheduler." },
            { key: "includeSpreadsheets", title: "Data Spreadsheets (.xlsx)", desc: "Contracts, Invoices, Payments, Tolls/Fines, Fleet, Clients, Expenses & Blacklist." },
            { key: "includeContracts", title: "Signed Contracts PDF Archive", desc: "PDF register of all signed rental agreements." },
            { key: "includeInvoices", title: "Tax Invoices PDF Archive", desc: "UAE 5% VAT & TRN invoice register." },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-border bg-gray-50/50 cursor-pointer hover:bg-gray-50"
            >
              <input
                type="checkbox"
                checked={backup[item.key] !== false}
                onChange={(e) => setBackup({ ...backup, [item.key]: e.target.checked })}
                className="mt-0.5"
              />
              <div>
                <div className="text-xs font-bold text-text-primary">{item.title}</div>
                <div className="text-[11px] text-text-muted mt-0.5">{item.desc}</div>
              </div>
            </label>
          ))}
        </div>

        <div className="p-3.5 rounded-xl bg-gray-50 border border-border text-[11px] text-text-secondary space-y-1">
          <div className="font-bold text-text-primary">Required `.env` keys for live Google Drive upload:</div>
          <div className="font-mono text-[10.5px] text-zinc-700">
            GOOGLE_DRIVE_CLIENT_EMAIL, GOOGLE_DRIVE_PRIVATE_KEY, GOOGLE_DRIVE_FOLDER_ID
          </div>
          <div className="text-text-muted">
            Privacy guarantee: Leon never uploads user passwords, portal credentials, or sensitive bank sign-in details.
          </div>
        </div>
      </form>
    </div>
  );
}
