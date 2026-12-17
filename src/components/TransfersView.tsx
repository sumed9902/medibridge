import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  History,
  Send,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import { AppState, TransferRequest, TransferStatus } from '../types';
import {
  evaluateBatchSafety,
  formatCurrency,
  formatTimestamp,
} from '../utils/calculations';
import { DemoSafetyNotice, StatusLabel } from './SharedUI';

interface TransfersViewProps {
  state: AppState;
  onTransitionTransfer: (
    transferId: string,
    nextStatus: TransferStatus,
    actor: string,
    note: string
  ) => void;
}

const STATUS_TABS: Array<'All' | TransferStatus> = [
  'All',
  'Suggested',
  'Pending Approval',
  'Approved',
  'Dispatched',
  'Received',
  'Rejected',
];

export function TransfersView({
  state,
  onTransitionTransfer,
}: TransfersViewProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | TransferStatus>('All');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<{
    transfer: TransferRequest;
    nextStatus: TransferStatus;
  } | null>(null);
  const [actorName, setActorName] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [formError, setFormError] = useState('');

  const facilityMap = useMemo(
    () => new Map(state.facilities.map((f) => [f.id, f])),
    [state.facilities]
  );

  const batchMap = useMemo(
    () => new Map(state.batches.map((b) => [b.id, b])),
    [state.batches]
  );

  const filteredTransfers = useMemo(() => {
    const sorted = [...state.transfers].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    if (statusFilter === 'All') return sorted;
    return sorted.filter((t) => t.status === statusFilter);
  }, [state.transfers, statusFilter]);

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { All: state.transfers.length };
    STATUS_TABS.slice(1).forEach((s) => (map[s] = 0));
    state.transfers.forEach((t) => {
      map[t.status] = (map[t.status] || 0) + 1;
    });
    return map;
  }, [state.transfers]);

  const openActionModal = (
    transfer: TransferRequest,
    nextStatus: TransferStatus
  ) => {
    const activeFac = facilityMap.get(state.activeFacilityId);
    const defaultActor =
      state.role === 'admin'
        ? 'Network Administrator (Demo)'
        : activeFac?.coordinator || 'Hospital Coordinator (Demo)';

    setActorName(defaultActor);
    setActionNote('');
    setFormError('');
    setActionModal({ transfer, nextStatus });
  };

  const handleConfirmAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    if (actorName.trim().length < 2) {
      setFormError('Authorised person name is required.');
      return;
    }
    if (actionNote.trim().length < 4) {
      setFormError('Please enter a brief audit note for the activity log.');
      return;
    }
    onTransitionTransfer(
      actionModal.transfer.id,
      actionModal.nextStatus,
      actorName.trim(),
      actionNote.trim()
    );
    setActionModal(null);
  };

  const getStatusTone = (
    status: TransferStatus
  ): 'success' | 'warning' | 'danger' | 'neutral' | 'teal' => {
    switch (status) {
      case 'Received':
        return 'success';
      case 'Approved':
      case 'Dispatched':
        return 'teal';
      case 'Pending Approval':
        return 'warning';
      case 'Rejected':
        return 'danger';
      default:
        return 'neutral';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Simulated Transfer Management
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Coordinate suggested transfers through human approval, simulated dispatch, and confirmed receipt with full timestamp history.
        </p>
      </div>

      <DemoSafetyNotice compact />

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-200/70 rounded-xl">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              statusFilter === tab
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab} ({statusCounts[tab] ?? 0})
          </button>
        ))}
      </div>

      {/* Transfers List */}
      {filteredTransfers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900">
            No transfers in &ldquo;{statusFilter}&rdquo;
          </p>
          <p className="text-sm text-slate-500">
            Run Smart Matching to generate new transfer suggestions or switch status filters.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredTransfers.map((tr) => {
            const sourceFac = facilityMap.get(tr.sourceFacilityId);
            const targetFac = facilityMap.get(tr.targetFacilityId);
            const sourceBatch = batchMap.get(tr.sourceBatchId);
            const safety = sourceBatch
              ? evaluateBatchSafety(sourceBatch, state.alerts)
              : null;
            const batchEligible = Boolean(safety?.eligibleForRedistribution);
            const isExpanded = expandedHistoryId === tr.id;

            return (
              <article
                key={tr.id}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-tabular font-semibold text-slate-800">
                        {tr.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <StatusLabel tone={getStatusTone(tr.status)} text={tr.status} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        Match Score {tr.matchScore}/100
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        Updated {formatTimestamp(tr.updatedAt)}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900">
                      {tr.genericName}{' '}
                      <span className="font-medium text-slate-600">
                        {tr.strength} · {tr.dosageForm}
                      </span>
                      <span className="ml-2 text-base font-mono-tabular text-teal-700">
                        ({tr.quantity.toLocaleString()} {tr.unit})
                      </span>
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
                      <span>{sourceFac?.name || 'Source Facility'}</span>
                      <ArrowRight className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>{targetFac?.name || 'Target Facility'}</span>
                      <span className="text-xs text-slate-500 font-normal font-mono-tabular">
                        · Est. Value {formatCurrency(tr.estimatedValueUsd)}
                      </span>
                    </div>
                  </div>

                  {/* Workflow Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {tr.status === 'Suggested' && (
                      <>
                        <button
                          type="button"
                          disabled={!batchEligible}
                          onClick={() => openActionModal(tr, 'Pending Approval')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Submit Request</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openActionModal(tr, 'Rejected')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}

                    {tr.status === 'Pending Approval' && (
                      <>
                        <button
                          type="button"
                          disabled={!batchEligible}
                          onClick={() => openActionModal(tr, 'Approved')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Transfer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openActionModal(tr, 'Rejected')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}

                    {tr.status === 'Approved' && (
                      <button
                        type="button"
                        disabled={!batchEligible}
                        onClick={() => openActionModal(tr, 'Dispatched')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>Mark Dispatched</span>
                      </button>
                    )}

                    {tr.status === 'Dispatched' && (
                      <button
                        type="button"
                        onClick={() => openActionModal(tr, 'Received')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Received</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistoryId(isExpanded ? null : tr.id)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>
                        {isExpanded
                          ? 'Hide History'
                          : `History (${tr.history.length})`}
                      </span>
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {tr.matchExplanation}
                </p>

                {!batchEligible &&
                  (tr.status === 'Suggested' ||
                    tr.status === 'Pending Approval' ||
                    tr.status === 'Approved') && (
                    <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>
                        Source batch is no longer safety-eligible ({safety?.summaryReason || 'Batch missing'}).{' '}
                        {tr.status === 'Approved' ? 'Dispatch blocked.' : 'Approval blocked.'}
                      </span>
                    </div>
                  )}

                {isExpanded && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-500" />
                      <span>Traceable Activity Log</span>
                    </div>
                    <div className="divide-y divide-slate-100 bg-slate-50 rounded-lg border border-slate-200">
                      {tr.history.map((ev) => (
                        <div
                          key={ev.id}
                          className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-slate-900">
                              {ev.status}
                            </span>
                            <span className="mx-1.5 text-slate-400">·</span>
                            <span className="text-slate-700">{ev.note}</span>
                          </div>
                          <div className="text-slate-500 font-mono-tabular shrink-0">
                            {ev.actor} · {formatTimestamp(ev.timestamp)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Action Confirmation Modal with Human Sign-Off */}
      {actionModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              Confirm: {actionModal.nextStatus}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Recording simulated transition for{' '}
              <strong>{actionModal.transfer.id}</strong> (
              {actionModal.transfer.quantity} {actionModal.transfer.unit} of{' '}
              {actionModal.transfer.genericName}).
              {actionModal.nextStatus === 'Received' &&
                ' Marking as Received will update demo inventory balances at both facilities.'}
            </p>

            <form onSubmit={handleConfirmAction} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Authorised Person / Role *
                </label>
                <input
                  type="text"
                  value={actorName}
                  onChange={(e) => setActorName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Audit Note *
                </label>
                <textarea
                  rows={2}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder="e.g. Verified cold-chain manifest and signed simulated release..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              {formError && <p className="text-xs text-red-600">{formError}</p>}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setActionModal(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 text-xs font-semibold text-white rounded-lg ${
                    actionModal.nextStatus === 'Rejected'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-teal-700 hover:bg-teal-800'
                  }`}
                >
                  Confirm {actionModal.nextStatus}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
