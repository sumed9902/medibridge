import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AppState } from '../types';
import {
  MatchCandidate,
  formatCurrency,
  formatShortDate,
  formatTimestamp,
  getDaysUntilExpiry,
  runSmartMatching,
} from '../utils/calculations';
import { InfoTooltip, StatusLabel } from './SharedUI';

interface MatchingViewProps {
  state: AppState;
  onCreateTransferRequest: (match: MatchCandidate, customQty: number) => void;
  onMarkMatchRun: () => void;
  onGoToTransfers: () => void;
}

export function MatchingView({
  state,
  onCreateTransferRequest,
  onMarkMatchRun,
  onGoToTransfers,
}: MatchingViewProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  const [customQuantities, setCustomQuantities] = useState<Record<string, string>>({});

  const result = useMemo(() => runSmartMatching(state), [state]);

  const handleFindMatches = () => {
    setIsRunning(true);
    setTimeout(() => {
      onMarkMatchRun();
      setIsRunning(false);
    }, 350);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Smart Redistribution Matching
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Matches verified surplus batches to facility shortages using exact generic name, strength, dosage form, shelf life, storage status, and grid distance.
          </p>
        </div>
        <button
          type="button"
          onClick={handleFindMatches}
          disabled={isRunning}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-70 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {isRunning ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Evaluating Inventory...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Find Matches</span>
            </>
          )}
        </button>
      </div>

      {/* Matching Summary Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-slate-500">Eligible Matches:</span>{' '}
            <strong className="font-mono-tabular text-slate-900">
              {result.eligibleMatches.length}
            </strong>
          </div>
          <div>
            <span className="text-slate-500">Blocked / Incompatible Pairs:</span>{' '}
            <strong className="font-mono-tabular text-slate-900">
              {result.rejectedPairs.length}
            </strong>
          </div>
          {state.lastMatchRunAt && (
            <div className="text-xs text-slate-500 font-mono-tabular">
              Last evaluated: {formatTimestamp(state.lastMatchRunAt)}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowBlocked((v) => !v)}
          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          {showBlocked
            ? 'Hide Blocked / Incompatible Pairs'
            : `Inspect Blocked Pairs (${result.rejectedPairs.length})`}
        </button>
      </div>

      {/* Optional Blocked / Incompatible Audit Panel */}
      {showBlocked && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-700" />
            <h2 className="text-sm font-bold text-slate-900">
              Excluded Pairs (Safety Gate & Specification Enforcement)
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            These combinations were evaluated across the live inventory and automatically rejected due to incompatible strengths, different dosage forms, recalls, expired dates, or unverified storage.
          </p>
          {result.rejectedPairs.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">No blocked pairs detected.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {result.rejectedPairs.map((rej) => (
                <div key={rej.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {rej.medicineName}: {rej.sourceFacilityName} ({rej.sourceSpec}) →{' '}
                      {rej.targetFacilityName} ({rej.targetSpec})
                    </div>
                    <div className="text-red-700 mt-0.5">{rej.reason}</div>
                  </div>
                  <StatusLabel tone="danger" text="Not Eligible" />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Eligible Match Cards */}
      {isRunning ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white border border-slate-200 rounded-xl p-6 animate-pulse space-y-3"
            >
              <div className="h-5 bg-slate-200 rounded w-1/3" />
              <div className="h-4 bg-slate-100 rounded w-2/3" />
              <div className="h-10 bg-slate-100 rounded w-full" />
            </div>
          ))}
        </div>
      ) : result.eligibleMatches.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <CheckCircle2 className="w-8 h-8 text-teal-700 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">
            No Eligible Surplus-to-Shortage Matches Found
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Either all facility shortages have been queued into transfers, or available surpluses do not safely match active shortages.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {result.eligibleMatches.map((match) => {
            const rawQty =
              customQuantities[match.id] ?? String(match.recommendedQty);
            const parsedQty = rawQty.trim() === '' ? NaN : Number(rawQty);
            const displayQty =
              Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
            const daysExp = getDaysUntilExpiry(match.surplusBatch.expiryDate);

            return (
              <article
                key={match.id}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <StatusLabel tone="teal" text={match.safetyEligibilityText} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        Batch {match.surplusBatch.batchNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">
                        Expires {formatShortDate(match.surplusBatch.expiryDate)} ({daysExp}d)
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900">
                      {match.surplusBatch.genericName}{' '}
                      <span className="font-medium text-slate-600">
                        {match.surplusBatch.strength} · {match.surplusBatch.dosageForm}
                      </span>
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800 pt-0.5">
                      <span>{match.sourceFacility.name}</span>
                      <ArrowRight className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>{match.targetFacility.name}</span>
                      <span className="text-xs text-slate-500 font-normal">
                        (~{match.distanceUnits} km grid distance)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                    <div className="text-left lg:text-right">
                      <div className="flex items-center lg:justify-end gap-1 text-xs text-slate-500">
                        <span>Match Score</span>
                        <InfoTooltip
                          text={`Urgency: ${match.scoreBreakdown.urgencyPts}/35 · Coverage: ${match.scoreBreakdown.coveragePts}/25 · Shelf-life: ${match.scoreBreakdown.shelfLifePts}/20 · Proximity: ${match.scoreBreakdown.proximityPts}/20`}
                        />
                      </div>
                      <div className="text-2xl font-bold text-teal-700 font-mono-tabular">
                        {match.matchScore}/100
                      </div>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 rounded-lg px-4 py-3 border border-slate-100">
                  {match.matchExplanation}
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-3 gap-4 sm:gap-6 text-xs">
                    <div>
                      <div className="text-slate-500">Available Surplus</div>
                      <div className="font-semibold text-slate-900 font-mono-tabular mt-0.5">
                        {match.transferableQty.toLocaleString()} {match.surplusBatch.unit}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Target Need (14d)</div>
                      <div className="font-semibold text-slate-900 font-mono-tabular mt-0.5">
                        {match.requestedQty.toLocaleString()} {match.surplusBatch.unit}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Est. Value</div>
                      <div className="font-semibold text-slate-900 font-mono-tabular mt-0.5">
                        {formatCurrency(
                          displayQty * match.surplusBatch.unitCostUsd
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {match.alreadyInWorkflow ? (
                      <button
                        type="button"
                        onClick={onGoToTransfers}
                        className="px-4 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap"
                      >
                        In Transfer Workflow →
                      </button>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor={`qty-${match.id}`}
                            className="text-xs font-medium text-slate-600 whitespace-nowrap"
                          >
                            Transfer Qty:
                          </label>
                          <input
                            id={`qty-${match.id}`}
                            type="number"
                            min={1}
                            max={match.transferableQty}
                            value={rawQty}
                            onChange={(e) => {
                              setCustomQuantities((prev) => ({
                                ...prev,
                                [match.id]: e.target.value,
                              }));
                            }}
                            className="w-20 px-2.5 py-1.5 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onCreateTransferRequest(match, parsedQty)
                          }
                          className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Submit Transfer Request
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
