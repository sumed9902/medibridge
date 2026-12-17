import React, { useMemo } from 'react';
import { BarChart3, CheckCircle2, Clock, TrendingUp } from 'lucide-react';
import { AppState } from '../types';
import {
  calculateStockPrediction,
  evaluateBatchSafety,
  formatCurrency,
  getDaysUntilExpiry,
} from '../utils/calculations';
import { InfoTooltip } from './SharedUI';

interface AnalyticsViewProps {
  state: AppState;
}

export function AnalyticsView({ state }: AnalyticsViewProps) {
  const analytics = useMemo(() => {
    const receivedTransfers = state.transfers.filter(
      (t) => t.status === 'Received'
    );
    const pipelineTransfers = state.transfers.filter(
      (t) =>
        t.status === 'Suggested' ||
        t.status === 'Pending Approval' ||
        t.status === 'Approved' ||
        t.status === 'Dispatched'
    );

    const confirmedUnits = receivedTransfers.reduce(
      (sum, t) => sum + t.quantity,
      0
    );
    const confirmedValue = receivedTransfers.reduce(
      (sum, t) => sum + t.estimatedValueUsd,
      0
    );
    const confirmedShortagesAddressed = receivedTransfers.length;

    const projectedUnits = pipelineTransfers.reduce(
      (sum, t) => sum + t.quantity,
      0
    );
    const projectedValue = pipelineTransfers.reduce(
      (sum, t) => sum + t.estimatedValueUsd,
      0
    );

    // Inventory approaching expiry (1-90 days)
    const expiringBuckets = {
      under30: { count: 0, units: 0, value: 0 },
      days31to90: { count: 0, units: 0, value: 0 },
      expired: { count: 0, units: 0, value: 0 },
    };

    let eligibleSurplusNearExpiryUnits = 0;

    state.batches.forEach((b) => {
      const days = getDaysUntilExpiry(b.expiryDate);
      const val = b.quantity * b.unitCostUsd;
      const pred = calculateStockPrediction(b);
      const safety = evaluateBatchSafety(b, state.alerts);

      if (days <= 0) {
        expiringBuckets.expired.count++;
        expiringBuckets.expired.units += b.quantity;
        expiringBuckets.expired.value += val;
      } else if (days <= 30) {
        expiringBuckets.under30.count++;
        expiringBuckets.under30.units += b.quantity;
        expiringBuckets.under30.value += val;
      } else if (days <= 90) {
        expiringBuckets.days31to90.count++;
        expiringBuckets.days31to90.units += b.quantity;
        expiringBuckets.days31to90.value += val;
        if (pred.transferableSurplusQty > 0 && safety.eligibleForRedistribution) {
          eligibleSurplusNearExpiryUnits += pred.transferableSurplusQty;
        }
      }
    });

    // Combine historical months with live current month ("Dec (Demo)")
    const monthlyTrend = [
      ...state.historicalImpact,
      {
        month: 'Dec (Live)',
        transfersCompleted: receivedTransfers.length,
        unitsRedistributed: confirmedUnits,
        valueRecoveredUsd: Math.round(confirmedValue),
      },
    ];

    const maxMonthlyValue = Math.max(
      100,
      ...monthlyTrend.map((m) => m.valueRecoveredUsd)
    );

    return {
      confirmedCount: receivedTransfers.length,
      confirmedUnits,
      confirmedValue,
      confirmedShortagesAddressed,
      pipelineCount: pipelineTransfers.length,
      projectedUnits,
      projectedValue,
      eligibleSurplusNearExpiryUnits,
      expiringBuckets,
      monthlyTrend,
      maxMonthlyValue,
    };
  }, [state]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Impact Analytics
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Clear separation between confirmed completed-transfer outcomes and projected network savings currently in the workflow.
        </p>
      </div>

      {/* Confirmed vs Projected Section Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Confirmed Completed-Transfer Impact */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmed Completed-Transfer Impact</span>
              </div>
              <h2 className="text-base font-bold text-slate-900 mt-1">
                Verified Outcomes (Received Transfers Only)
              </h2>
            </div>
            <InfoTooltip text="Calculated strictly from simulated transfers marked as Received in the current session." />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Completed Transfers</div>
              <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
                {analytics.confirmedCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {analytics.confirmedShortagesAddressed} shortages addressed
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Units Redistributed</div>
              <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
                {analytics.confirmedUnits.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Confirmed received stock
              </div>
            </div>

            <div className="col-span-2 bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-emerald-800">
                  Confirmed Medicine Value Recovered
                </div>
                <div className="text-xs text-emerald-700 mt-0.5">
                  Based on unit value of completed transfers
                </div>
              </div>
              <div className="text-2xl font-bold text-emerald-800 font-mono-tabular">
                {formatCurrency(analytics.confirmedValue)}
              </div>
            </div>
          </div>
        </section>

        {/* Projected Network Impact */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700">
                <TrendingUp className="w-4 h-4" />
                <span>Projected Workflow Impact</span>
              </div>
              <h2 className="text-base font-bold text-slate-900 mt-1">
                Potential Gains (Suggested &amp; In-Progress)
              </h2>
            </div>
            <InfoTooltip text="Projected impact from transfers currently Suggested, Pending Approval, Approved, or Dispatched—not yet confirmed received." />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Active Pipeline Transfers</div>
              <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
                {analytics.pipelineCount}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Awaiting approval or transit
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Projected Wastage Avoided</div>
              <div className="text-2xl font-bold text-slate-900 font-mono-tabular mt-1">
                {analytics.projectedUnits.toLocaleString()}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                +{analytics.eligibleSurplusNearExpiryUnits.toLocaleString()} excess near-expiry units
              </div>
            </div>

            <div className="col-span-2 bg-teal-50/60 border border-teal-200 rounded-xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-teal-800">
                  Projected Value Recoverable
                </div>
                <div className="text-xs text-teal-700 mt-0.5">
                  Requires authorised approval and receipt confirmation
                </div>
              </div>
              <div className="text-2xl font-bold text-teal-800 font-mono-tabular">
                {formatCurrency(analytics.projectedValue)}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Row: Monthly Trends + Inventory Approaching Expiry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Monthly Redistribution Value Trend
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Historical baseline (Jul–Nov) alongside live current-session completed transfers
              </p>
            </div>
            <BarChart3 className="w-4 h-4 text-teal-700" />
          </div>

          <div className="grid grid-cols-6 gap-3 items-end h-52 pt-4">
            {analytics.monthlyTrend.map((point) => {
              const heightPct = Math.max(
                6,
                Math.round(
                  (point.valueRecoveredUsd / analytics.maxMonthlyValue) * 100
                )
              );
              const isLive = point.month.includes('Live');
              return (
                <div
                  key={point.month}
                  className="flex flex-col items-center justify-end h-full gap-2"
                >
                  <div className="text-[11px] font-mono-tabular font-semibold text-slate-700">
                    {formatCurrency(point.valueRecoveredUsd)}
                  </div>
                  <div className="w-full max-w-[44px] flex-1 flex items-end bg-slate-100 rounded-t-lg overflow-hidden">
                    <div
                      className={`w-full rounded-t-lg transition-all ${
                        isLive ? 'bg-emerald-600' : 'bg-teal-700'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <div className="text-xs font-medium text-slate-600 text-center">
                    {point.month}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Inventory Approaching Expiry
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Risk breakdown across all active demo batches
              </p>
            </div>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>

          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-amber-900">
                  31–90 Days Remaining
                </div>
                <div className="text-xs text-amber-800 mt-0.5">
                  {analytics.expiringBuckets.days31to90.count} batches ·{' '}
                  {analytics.expiringBuckets.days31to90.units.toLocaleString()} units (transfer window)
                </div>
              </div>
              <div className="text-base font-bold font-mono-tabular text-amber-900">
                {formatCurrency(analytics.expiringBuckets.days31to90.value)}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-red-50/70 border border-red-200 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-red-900">
                  ≤ 30 Days Remaining
                </div>
                <div className="text-xs text-red-800 mt-0.5">
                  {analytics.expiringBuckets.under30.count} batches ·{' '}
                  {analytics.expiringBuckets.under30.units.toLocaleString()} units (local review only)
                </div>
              </div>
              <div className="text-base font-bold font-mono-tabular text-red-900">
                {formatCurrency(analytics.expiringBuckets.under30.value)}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Expired (Blocked)
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {analytics.expiringBuckets.expired.count} batches ·{' '}
                  {analytics.expiringBuckets.expired.units.toLocaleString()} units quarantined
                </div>
              </div>
              <div className="text-base font-bold font-mono-tabular text-slate-700">
                {formatCurrency(analytics.expiringBuckets.expired.value)}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
