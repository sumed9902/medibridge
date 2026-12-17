import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AppState, MedicineBatch, SafetyStatus } from '../types';
import {
  evaluateBatchSafety,
  formatShortDate,
  formatTimestamp,
} from '../utils/calculations';
import { DemoSafetyNotice, StatusLabel } from './SharedUI';

interface SafetyViewProps {
  state: AppState;
  initialBatchId?: string | null;
  onSaveManualReview: (
    batchId: string,
    review: NonNullable<MedicineBatch['manualReview']>
  ) => void;
}

export function SafetyView({
  state,
  initialBatchId,
  onSaveManualReview,
}: SafetyViewProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | SafetyStatus>('ALL');
  const [selectedBatchId, setSelectedBatchId] = useState<string>(
    initialBatchId || state.batches[0]?.id || ''
  );

  const [reviewerName, setReviewerName] = useState('Dr. Elena Vance, PharmD');
  const [decision, setDecision] = useState<
    'Verified' | 'Hold for Inspection' | 'Quarantined'
  >('Verified');
  const [notes, setNotes] = useState('');
  const [reviewError, setReviewError] = useState('');

  useEffect(() => {
    if (initialBatchId && state.batches.some((b) => b.id === initialBatchId)) {
      setSelectedBatchId(initialBatchId);
    }
  }, [initialBatchId, state.batches]);

  const facilityMap = useMemo(
    () => new Map(state.facilities.map((f) => [f.id, f])),
    [state.facilities]
  );

  const evaluatedBatches = useMemo(() => {
    return state.batches.map((batch) => ({
      batch,
      facility: facilityMap.get(batch.facilityId),
      safety: evaluateBatchSafety(batch, state.alerts),
    }));
  }, [state.batches, state.alerts, facilityMap]);

  const filteredList = useMemo(() => {
    if (statusFilter === 'ALL') return evaluatedBatches;
    return evaluatedBatches.filter((item) => item.safety.status === statusFilter);
  }, [evaluatedBatches, statusFilter]);

  const selectedItem =
    evaluatedBatches.find((b) => b.batch.id === selectedBatchId) ||
    filteredList[0] ||
    evaluatedBatches[0];

  const counts = useMemo(() => {
    let pass = 0;
    let review = 0;
    let blocked = 0;
    evaluatedBatches.forEach((b) => {
      if (b.safety.status === 'PASS') pass++;
      else if (b.safety.status === 'REVIEW') review++;
      else blocked++;
    });
    return { pass, review, blocked };
  }, [evaluatedBatches]);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    if (reviewerName.trim().length < 2) {
      setReviewError('Enter the authorised reviewer name.');
      return;
    }
    if (notes.trim().length < 5) {
      setReviewError('Provide brief inspection notes (at least 5 characters).');
      return;
    }
    setReviewError('');
    onSaveManualReview(selectedItem.batch.id, {
      decision,
      reviewerName: reviewerName.trim(),
      reviewerRole:
        state.role === 'admin' ? 'Network Administrator' : 'Facility Pharmacist (Demo)',
      notes: notes.trim(),
      reviewedAt: new Date().toISOString(),
    });
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Batch Safety Verification
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Automated 7-point safety inspection against expiry dates, demo recall notices, cold-chain logs, and packaging integrity.
        </p>
      </div>

      <DemoSafetyNotice compact />

      {/* Filter & Summary Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              { id: 'ALL', label: `All (${evaluatedBatches.length})` },
              { id: 'PASS', label: `PASS (${counts.pass})` },
              { id: 'REVIEW', label: `REVIEW (${counts.review})` },
              { id: 'BLOCKED', label: `BLOCKED (${counts.blocked})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Queue List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            Select a Batch to Inspect ({filteredList.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
            {filteredList.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No batches with {statusFilter} status.
              </div>
            ) : (
              filteredList.map(({ batch, facility, safety }) => {
                const isSelected = selectedItem?.batch.id === batch.id;
                return (
                  <button
                    key={batch.id}
                    type="button"
                    onClick={() => setSelectedBatchId(batch.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors flex items-start justify-between gap-3 ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">
                        {batch.genericName} ({batch.strength})
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {batch.batchNumber} · {facility?.name}
                      </div>
                    </div>
                    <StatusLabel
                      tone={
                        safety.status === 'PASS'
                          ? 'success'
                          : safety.status === 'REVIEW'
                          ? 'warning'
                          : 'danger'
                      }
                      text={safety.status}
                    />
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detailed Inspection Panel */}
        <div className="lg:col-span-7 space-y-5">
          {selectedItem ? (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-mono-tabular text-slate-500">
                      Batch {selectedItem.batch.batchNumber} ·{' '}
                      {selectedItem.facility?.name}
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 mt-1">
                      {selectedItem.batch.genericName}{' '}
                      <span className="font-medium text-slate-600">
                        {selectedItem.batch.strength} · {selectedItem.batch.dosageForm}
                      </span>
                    </h2>
                    <div className="text-xs text-slate-500 mt-1">
                      {selectedItem.batch.quantity.toLocaleString()}{' '}
                      {selectedItem.batch.unit} · Expires{' '}
                      {formatShortDate(selectedItem.batch.expiryDate)}
                    </div>
                  </div>

                  <div className="shrink-0">
                    <StatusLabel
                      tone={
                        selectedItem.safety.status === 'PASS'
                          ? 'success'
                          : selectedItem.safety.status === 'REVIEW'
                          ? 'warning'
                          : 'danger'
                      }
                      text={`Overall: ${selectedItem.safety.status}`}
                    />
                  </div>
                </div>

                <div
                  className={`rounded-lg p-3.5 text-xs leading-relaxed border ${
                    selectedItem.safety.status === 'PASS'
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : selectedItem.safety.status === 'REVIEW'
                      ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                      : 'bg-red-50/70 border-red-200 text-red-900'
                  }`}
                >
                  <p className="font-semibold">{selectedItem.safety.summaryReason}</p>
                  <p className="mt-1 opacity-90">
                    Automated check status is informational only and never constitutes legal, regulatory, or licensed pharmacist approval.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-slate-900">
                    7-Point Verification Checklist
                  </h3>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {selectedItem.safety.checks.map((chk) => (
                      <div
                        key={chk.key}
                        className="p-3.5 flex items-start justify-between gap-4"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {chk.outcome === 'PASS' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                          ) : chk.outcome === 'REVIEW' ? (
                            <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                          ) : (
                            <ShieldAlert className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                          )}
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {chk.label}
                            </div>
                            <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                              {chk.detail}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-mono-tabular font-semibold shrink-0 ${
                            chk.outcome === 'PASS'
                              ? 'text-emerald-700'
                              : chk.outcome === 'REVIEW'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {chk.outcome}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Manual Authorised Review Panel */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-teal-700" />
                  <h3 className="text-base font-bold text-slate-900">
                    Manual Authorised Review
                  </h3>
                </div>

                {selectedItem.batch.manualReview && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1">
                    <div className="font-semibold text-slate-900">
                      Latest Manual Review: {selectedItem.batch.manualReview.decision}
                    </div>
                    <div className="text-slate-600">
                      {selectedItem.batch.manualReview.notes}
                    </div>
                    <div className="text-slate-400 font-mono-tabular">
                      By {selectedItem.batch.manualReview.reviewerName} (
                      {selectedItem.batch.manualReview.reviewerRole}) ·{' '}
                      {formatTimestamp(selectedItem.batch.manualReview.reviewedAt)}
                    </div>
                  </div>
                )}

                <form onSubmit={handleReviewSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Authorised Reviewer Name
                      </label>
                      <input
                        type="text"
                        value={reviewerName}
                        onChange={(e) => setReviewerName(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Review Decision
                      </label>
                      <select
                        value={decision}
                        onChange={(e) =>
                          setDecision(
                            e.target.value as
                              | 'Verified'
                              | 'Hold for Inspection'
                              | 'Quarantined'
                          )
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      >
                        <option value="Verified">Verified (Clear Advisory Only)</option>
                        <option value="Hold for Inspection">Hold for Inspection</option>
                        <option value="Quarantined">Quarantined (Block Batch)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Inspection & Sign-off Notes
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Document physical packaging check, storage log review, or quarantine rationale..."
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>

                  {reviewError && (
                    <p className="text-xs text-red-600">{reviewError}</p>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-slate-500">
                      Hard safety blocks (expired, recalled, damaged, unverified storage) cannot be bypassed by manual verification.
                    </p>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Record Review
                    </button>
                  </div>
                </form>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              Select a batch from the list to inspect verification results.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
