"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";

function fmtAed(v?: number) {
  return `AED ${Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function ContractTollsStatementPage() {
  const { id } = useParams<{ id: string }>();
  const [items, setItems] = useState<any[]>([]);
  const [contract, setContract] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch(`/api/tolls-fines?contractId=${id}`, { cache: "no-store" }).then((r) => r.json()),
      fetch(`/api/contracts/${id}`, { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([tollsData, contractData]) => {
        setItems(tollsData.items || []);
        setContract(contractData.contract || contractData);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="p-10 text-sm text-zinc-500">Loading Tolls & Fines statement...</div>;

  const totalBase = items.reduce((a, i) => a + Number(i.baseAmount || 0) + Number(i.knowledgeFee || 0), 0);
  const totalAdmin = items.reduce((a, i) => a + Number(i.adminFee || 0), 0);
  const totalVat = items.reduce((a, i) => a + Number(i.vatAmount || 0), 0);
  const grandTotal = items.reduce((a, i) => a + Number(i.totalBilledAmount || 0), 0);

  return (
    <div className="min-h-screen bg-zinc-100 py-8 px-4 print:bg-white print:p-0">
      <div className="max-w-3xl mx-auto mb-4 flex justify-end print:hidden">
        <button
          onClick={() => window.print()}
          className="h-9 px-4 inline-flex items-center gap-2 text-xs font-bold bg-zinc-900 text-white rounded-lg"
        >
          <Printer className="w-4 h-4" />
          Print Tolls & Fines PDF
        </button>
      </div>

      <div className="max-w-3xl mx-auto bg-white border border-zinc-200 rounded-xl p-8 print:border-0 shadow-sm space-y-6">
        <div className="flex justify-between items-start border-b border-zinc-200 pb-5">
          <div>
            <h1 className="text-xl font-extrabold text-zinc-900">TOLLS & TRAFFIC FINES STATEMENT</h1>
            <p className="text-xs text-zinc-500">كشف بوابات التعرفة (سالك / درب) والمخالفات المرورية</p>
          </div>
          <div className="text-right text-xs">
            <div className="font-bold text-red-600 text-sm">
              Contract #{contract?.contractNumber || id.slice(-6)}
            </div>
            <div>{contract?.clientId?.name || contract?.personalizedPersonName || "Customer"}</div>
            <div>
              {contract?.unitId ? `${contract.unitId.make} ${contract.unitId.model} (${contract.unitId.plate})` : ""}
            </div>
          </div>
        </div>

        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-zinc-50 border-y border-zinc-200 font-bold text-zinc-600 uppercase">
              <th className="py-2.5 px-3">Date & Time</th>
              <th className="py-2.5 px-3">Authority / Ref</th>
              <th className="py-2.5 px-3">Location / Violation</th>
              <th className="py-2.5 px-3 text-right">Govt + KF</th>
              <th className="py-2.5 px-3 text-right">Admin + VAT</th>
              <th className="py-2.5 px-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {items.map((t: any) => (
              <tr key={t._id}>
                <td className="py-2.5 px-3">{new Date(t.occurredAt).toLocaleString("en-GB")}</td>
                <td className="py-2.5 px-3">
                  <div className="font-bold text-zinc-900">{t.authority}</div>
                  <div className="font-mono text-[10px] text-zinc-500">{t.externalRef}</div>
                </td>
                <td className="py-2.5 px-3">
                  <div>{t.offenceTitle || t.category}</div>
                  {t.locationOrGate && <div className="text-zinc-500">{t.locationOrGate}</div>}
                </td>
                <td className="py-2.5 px-3 text-right">{fmtAed(Number(t.baseAmount || 0) + Number(t.knowledgeFee || 0))}</td>
                <td className="py-2.5 px-3 text-right">{fmtAed(Number(t.adminFee || 0) + Number(t.vatAmount || 0))}</td>
                <td className="py-2.5 px-3 text-right font-bold">{fmtAed(t.totalBilledAmount)}</td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-zinc-400">
                  No Salik, Darb, or traffic fine transactions matched to this contract.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="max-w-xs ml-auto space-y-1.5 text-xs border-t border-zinc-200 pt-4">
          <div className="flex justify-between">
            <span className="text-zinc-500">Govt Fines / Tolls (0% VAT)</span>
            <span className="font-semibold">{fmtAed(totalBase)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Admin / Processing Fees</span>
            <span className="font-semibold">{fmtAed(totalAdmin)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">UAE VAT (5% on Fees)</span>
            <span className="font-semibold">{fmtAed(totalVat)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold text-zinc-900 border-t border-zinc-200 pt-1.5">
            <span>Total Recoverable</span>
            <span>{fmtAed(grandTotal)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
