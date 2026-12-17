import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Plus,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { AppState, NavPage, QualityAlert, TransferStatus } from '../types';
import {
  calculateStockPrediction,
  evaluateBatchSafety,
  formatCurrency,
  formatShortDate,
  formatTimestamp,
} from '../utils/calculations';
import { DemoSafetyNotice, StatusLabel } from './SharedUI';

interface AdminViewProps {
  state: AppState;
  onTransitionTransfer: (
    transferId: string,
    nextStatus: TransferStatus,
    actor: string,
    note: string
  ) => void;
  onToggleAlertActive: (alertId: string) => void;
  onAddAlert: (alert: Omit<QualityAlert, 'id' | 'issuedDate' | 'active'>) => void;
  onNavigate: (page: NavPage) => void;
}

export function AdminView({
  state,
  onTransitionTransfer,
  onToggleAlertActive,
  onAddAlert,
  onNavigate,
}: AdminViewProps) {
  const [showAlertForm, setShowAlertForm] = useState(false);
  const [alertBatch, setAlertBatch] = useState(state.batches[0]?.batchNumber || '');
  const [alertSeverity, setAlertSeverity] = useState<QualityAlert['severity']>('Quality Advisory');
  const [alertTitle, setAlertTitle] = useState('');
  const [alertDescription, setAlertDescription] = useState('');
  const [alertError, setAlertError] = useState('');

  const facilityMap = useMemo(
    () => new Map(state.facilities.map((f) => [f.id, f])),
    [state.facilities]
  );

  const batchMap = useMemo(
    () => new Map(state.batches.map((b) => [b.id, b])),
    [state.batches]
  );

  const approvalQueue = useMemo(
    () => state.transfers.filter((t) => t.status === 'Pending Approval'),
    [state.transfers]
  );

  const facilitySummaries = useMemo(() => {
    return state.facilities.map((fac) => {
      const batches = state.batches.filter((b) => b.facilityId === fac.id);
      let totalValue = 0;
      let surplus = 0;
      let shortages = 0;
      let blocked = 0;

      batches.forEach((b) => {
        totalValue += b.quantity * b.unitCostUsd;
        const p = calculateStockPrediction(b);
        const s = evaluateBatchSafety(b, state.alerts);
        if (p.isSurplus) surplus++;
        if (p.classification === 'Critical' || p.classification === 'Warning') {
          shortages++;
        }
        if (s.status === 'BLOCKED') blocked++;
      });

      return {
        facility: fac,
        batchCount: batches.length,
        totalValue,
        surplus,
        shortages,
        blocked,
      };
    });
  }, [state.facilities, state.batches, state.alerts]);

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertBatch.trim() || alertTitle.trim().length < 4 || alertDescription.trim().length < 6) {
      setAlertError('Batch number, alert title, and description are required.');
      return;
    }
    const matchedBatch = state.batches.find(
      (b) => b.batchNumber.toLowerCase() === alertBatch.trim().toLowerCase()
    );
    onAddAlert({
      batchNumber: alertBatch.trim(),
      genericName: matchedBatch?.genericName || 'Unknown Medicine',
      severity: alertSeverity,
      title: alertTitle.trim(),
      description: alertDescription.trim(),
    });
    setAlertTitle('');
    setAlertDescription('');
    setAlertError('');
    setShowAlertForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Network Administrator Console
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            System-wide facility oversight, pending transfer approval queue, safety alert registry, and network activity log.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('analytics')}
          className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Open Impact Reports
        </button>
      </div>

      <DemoSafetyNotice compact />

      {/* Transfer Approval Queue */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Transfer Approval Queue ({approvalQueue.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Transfers require human authorisation before simulated dispatch
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('transfers')}
            className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
          >
            View All Transfers
          </button>
        </div>

        {approvalQueue.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500">
            No transfers currently waiting for approval.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {approvalQueue.map((tr) => {
              const sourceFac = facilityMap.get(tr.sourceFacilityId);
              const targetFac = facilityMap.get(tr.targetFacilityId);
              const sourceBatch = batchMap.get(tr.sourceBatchId);
              const safety = sourceBatch
                ? evaluateBatchSafety(sourceBatch, state.alerts)
                : null;
              const eligible = Boolean(safety?.eligibleForRedistribution);

              return (
                <div
                  key={tr.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500 font-mono-tabular">
                      {tr.id} · Requested by {tr.requestedBy} · Score {tr.matchScore}/100
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {tr.genericName} {tr.strength} ({tr.quantity} {tr.unit}) —{' '}
                      {sourceFac?.name} → {targetFac?.name}
                    </div>
                    <div className="text-xs text-slate-600">{tr.matchExplanation}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!eligible}
                      onClick={() =>
                        onTransitionTransfer(
                          tr.id,
                          'Approved',
                          'Network Administrator (Demo)',
                          'Approved from Admin Console after verifying automated safety eligibility.'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onTransitionTransfer(
                          tr.id,
                          'Rejected',
                          'Network Administrator (Demo)',
                          'Rejected by Network Administrator from approval queue.'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Participating Facilities Overview Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-bold text-slate-900">
              All Participating Demo Facilities ({facilitySummaries.length})
            </h2>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Facility</th>
                <th className="py-3 px-4">Coordinator</th>
                <th className="py-3 px-4 text-right">Batches</th>
                <th className="py-3 px-4 text-right">Surplus</th>
                <th className="py-3 px-4 text-right">Shortages</th>
                <th className="py-3 px-4 text-right">Safety Blocked</th>
                <th className="py-3 px-4 text-right">Est. Stock Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {facilitySummaries.map((item) => (
                <tr key={item.facility.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">
                      {item.facility.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {item.facility.code} · {item.facility.sector}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">
                    {item.facility.coordinator}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    {item.batchCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-teal-700 font-semibold">
                    {item.surplus}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-amber-700 font-semibold">
                    {item.shortages}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-red-700 font-semibold">
                    {item.blocked}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                    {formatCurrency(item.totalValue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Safety Alerts Registry & Facility Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-600" />
              <h2 className="text-base font-bold text-slate-900">
                Demo Safety &amp; Recall Alerts ({state.alerts.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAlertForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAlertForm ? 'Cancel' : 'Log Demo Alert'}</span>
            </button>
          </div>

          {showAlertForm && (
            <form
              onSubmit={handleCreateAlert}
              className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch Number
                  </label>
                  <select
                    value={alertBatch}
                    onChange={(e) => setAlertBatch(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono-tabular"
                  >
                    {state.batches.map((b) => (
                      <option key={b.id} value={b.batchNumber}>
                        {b.batchNumber} ({b.genericName})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alert Severity
                  </label>
                  <select
                    value={alertSeverity}
                    onChange={(e) =>
                      setAlertSeverity(e.target.value as QualityAlert['severity'])
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Recall">Recall (Blocks Transfer)</option>
                    <option value="Storage Alert">Storage Alert</option>
                    <option value="Quality Advisory">Quality Advisory</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alert Title
                </label>
                <input
                  type="text"
                  value={alertTitle}
                  onChange={(e) => setAlertTitle(e.target.value)}
                  placeholder="e.g. Demo Quality Hold — Packaging Seal Check"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Details
                </label>
                <textarea
                  rows={2}
                  value={alertDescription}
                  onChange={(e) => setAlertDescription(e.target.value)}
                  placeholder="Describe the simulated quality or recall notice..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              {alertError && <p className="text-xs text-red-600">{alertError}</p>}
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  Publish Demo Alert
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100">
            {state.alerts.map((al) => (
              <div
                key={al.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <StatusLabel
                      tone={
                        !al.active
                          ? 'neutral'
                          : al.severity === 'Recall'
                          ? 'danger'
                          : 'warning'
                      }
                      text={al.active ? al.severity : `${al.severity} (Resolved)`}
                    />
                    <span className="font-mono-tabular text-slate-500">
                      {al.batchNumber}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">
                      Issued {formatShortDate(al.issuedDate)}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900">
                    {al.title}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {al.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleAlertActive(al.id)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 self-start"
                >
                  {al.active ? 'Resolve Alert' : 'Reopen Alert'}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">
              System-Wide Activity Log
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Most recent actions across all facilities
            </p>
          </div>
          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {state.activities.map((act) => (
              <div key={act.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500 font-mono-tabular">
                  <span className="font-semibold text-slate-800">{act.category}</span>
                  <span>{formatTimestamp(act.timestamp)}</span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{act.summary}</p>
                <div className="text-[11px] text-slate-400">{act.actor}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
