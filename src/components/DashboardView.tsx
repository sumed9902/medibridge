import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Package,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { AppState, NavPage } from '../types';
import {
  calculateStockPrediction,
  evaluateBatchSafety,
  formatTimestamp,
  getDaysUntilExpiry,
  runSmartMatching,
} from '../utils/calculations';
import { DemoSafetyNotice, InfoTooltip, StatusLabel } from './SharedUI';

interface DashboardViewProps {
  state: AppState;
  onNavigate: (page: NavPage) => void;
  onInspectBatchSafety: (batchId: string) => void;
}

export function DashboardView({
  state,
  onNavigate,
  onInspectBatchSafety,
}: DashboardViewProps) {
  const facilityMap = useMemo(
    () => new Map(state.facilities.map((f) => [f.id, f])),
    [state.facilities]
  );

  const metrics = useMemo(() => {
    let surplusCount = 0;
    let shortageCount = 0;
    let expiryAlertsCount = 0;

    const facilityBreakdown = state.facilities.map((fac) => {
      const facBatches = state.batches.filter((b) => b.facilityId === fac.id);
      let surplus = 0;
      let shortage = 0;
      let healthy = 0;
      facBatches.forEach((b) => {
        const pred = calculateStockPrediction(b);
        if (pred.isSurplus) surplus++;
        else if (pred.classification === 'Critical' || pred.classification === 'Warning') shortage++;
        else healthy++;
      });
      return {
        facility: fac,
        surplus,
        shortage,
        healthy,
        total: facBatches.length,
      };
    });

    const urgentAlerts: Array<{
      id: string;
      severity: 'Critical' | 'Warning' | 'Safety';
      title: string;
      detail: string;
      facilityName: string;
      actionLabel: string;
      actionTarget: () => void;
    }> = [];

    state.batches.forEach((batch) => {
      const pred = calculateStockPrediction(batch);
      const safety = evaluateBatchSafety(batch, state.alerts);
      const daysExp = getDaysUntilExpiry(batch.expiryDate);
      const facName = facilityMap.get(batch.facilityId)?.name || 'Unknown Facility';

      if (pred.isSurplus) surplusCount++;
      if (pred.classification === 'Critical' || pred.classification === 'Warning') {
        shortageCount++;
      }
      if (daysExp <= 45) {
        expiryAlertsCount++;
      }

      if (pred.classification === 'Critical') {
        urgentAlerts.push({
          id: `alert-short-${batch.id}`,
          severity: 'Critical',
          title: `${batch.genericName} (${batch.strength}) — ${pred.daysOfStock} days left`,
          detail: `Only ${batch.quantity} ${batch.unit} remaining at ${batch.avgDailyConsumption} ${batch.unit}/day.`,
          facilityName: facName,
          actionLabel: 'Find Match',
          actionTarget: () => onNavigate('matching'),
        });
      }

      if (safety.status === 'BLOCKED') {
        urgentAlerts.push({
          id: `alert-safe-${batch.id}`,
          severity: 'Safety',
          title: `Batch ${batch.batchNumber} (${batch.genericName}) — Blocked`,
          detail: safety.summaryReason,
          facilityName: facName,
          actionLabel: 'Inspect Safety',
          actionTarget: () => onInspectBatchSafety(batch.id),
        });
      } else if (daysExp > 0 && daysExp <= 30) {
        urgentAlerts.push({
          id: `alert-exp-${batch.id}`,
          severity: 'Warning',
          title: `Expiring in ${daysExp} days — ${batch.genericName} (${batch.batchNumber})`,
          detail: `${batch.quantity} ${batch.unit} approaching expiry; requires manual review.`,
          facilityName: facName,
          actionLabel: 'Inspect Safety',
          actionTarget: () => onInspectBatchSafety(batch.id),
        });
      }
    });

    const matchingResult = runSmartMatching(state);
    const completedTransfers = state.transfers.filter((t) => t.status === 'Received').length;
    const activeSuggested = state.transfers.filter((t) => t.status === 'Suggested').length;
    const potentialMatchesCount = Math.max(
      matchingResult.eligibleMatches.length,
      activeSuggested
    );

    return {
      totalFacilities: state.facilities.length,
      totalBatches: state.batches.length,
      surplusCount,
      shortageCount,
      potentialMatchesCount,
      completedTransfers,
      expiryAlertsCount,
      facilityBreakdown,
      urgentAlerts: urgentAlerts.slice(0, 6),
    };
  }, [state, facilityMap, onNavigate, onInspectBatchSafety]);

  const maxFacilityBar = Math.max(
    1,
    ...metrics.facilityBreakdown.map((f) => Math.max(f.surplus, f.shortage, f.healthy))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Network Overview Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Live summary across all participating demonstration facilities. All counts update immediately as inventory or transfers change.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            Manage Inventory
          </button>
          <button
            type="button"
            onClick={() => onNavigate('transfers')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Review Transfers
          </button>
        </div>
      </div>

      <DemoSafetyNotice compact />

      {/* KPI Grid */}
      <section aria-label="Key Network Metrics" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigate('map')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-600 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Facilities</span>
            <Building2 className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.totalFacilities}
          </div>
          <div className="mt-1 text-xs text-slate-500">Demo sites</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-600 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Batches</span>
            <Package className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.totalBatches}
          </div>
          <div className="mt-1 text-xs text-slate-500">Tracked lots</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-600 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span className="flex items-center gap-1">
              Surplus
              <InfoTooltip text="Batches with >= 20 days of supply on hand above a 14-day safety buffer." />
            </span>
            <CheckCircle2 className="w-4 h-4 text-teal-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-teal-700 tabular-nums">
            {metrics.surplusCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Excess lots</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('predictions')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-600 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Shortage Alerts</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {metrics.shortageCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">≤ 7 days stock</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('matching')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-600 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Potential Matches</span>
            <Sparkles className="w-4 h-4 text-teal-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.potentialMatchesCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Eligible pairs</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('transfers')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-600 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Demo Transfers</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {metrics.completedTransfers}
          </div>
          <div className="mt-1 text-xs text-slate-500">Completed</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('safety')}
          className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-teal-600 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Expiry Alerts</span>
            <Clock className="w-4 h-4 text-red-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            {metrics.expiryAlertsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">≤ 45 days / exp</div>
        </button>
      </section>

      {/* Main Two-Column Grid: Charts & Urgent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Shortage and Surplus Chart by Facility */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Surplus vs. Shortage Distribution by Facility
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Batch counts categorized by current consumption runway
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
                  Surplus (≥20d)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" />
                  Healthy (8–19d)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 inline-block" />
                  Shortage (≤7d)
                </span>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              {metrics.facilityBreakdown.map((item) => (
                <div key={item.facility.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 truncate pr-2">
                      {item.facility.name}
                    </span>
                    <span className="font-mono-tabular text-slate-500 shrink-0">
                      {item.surplus} surplus · {item.healthy} healthy · {item.shortage} shortage
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 items-center">
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-600 rounded-full transition-all"
                        style={{ width: `${(item.surplus / maxFacilityBar) * 100}%` }}
                      />
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-slate-400 rounded-full transition-all"
                        style={{ width: `${(item.healthy / maxFacilityBar) * 100}%` }}
                      />
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 rounded-full transition-all"
                        style={{ width: `${(item.shortage / maxFacilityBar) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Click into Network Map to inspect spatial facility positions.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Open Network Map</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Urgent Alerts List */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Urgent Action Alerts</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Critical ≤3-day shortages, blocked lots, and near-expiry batches
              </p>
            </div>
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
          </div>

          {metrics.urgentAlerts.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mb-2" />
              <p className="text-sm font-semibold text-slate-800">No urgent alerts right now</p>
              <p className="text-xs text-slate-500 mt-1">
                All tracked demo batches are currently within nominal thresholds.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 flex-1">
              {metrics.urgentAlerts.map((alert) => (
                <div key={alert.id} className="py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <StatusLabel
                      tone={
                        alert.severity === 'Critical' || alert.severity === 'Safety'
                          ? 'danger'
                          : 'warning'
                      }
                      text={
                        alert.severity === 'Critical'
                          ? 'Critical Shortage'
                          : alert.severity === 'Safety'
                          ? 'Safety Blocked'
                          : 'Expiry Review'
                      }
                    />
                    <div className="text-sm font-semibold text-slate-900 leading-snug">
                      {alert.title}
                    </div>
                    <div className="text-xs text-slate-600 leading-relaxed">{alert.detail}</div>
                    <div className="text-xs text-slate-400">{alert.facilityName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={alert.actionTarget}
                    className="px-2.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {alert.actionLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Activities */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Network Activity</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Traceable log of inventory updates, safety checks, and transfer state changes
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('transfers')}
            className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
          >
            View Transfer Log
          </button>
        </div>

        <div className="divide-y divide-slate-100">
          {state.activities.slice(0, 6).map((act) => (
            <div
              key={act.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
            >
              <div className="min-w-0">
                <span className="font-semibold text-slate-900">{act.category}</span>
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-700">{act.summary}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0 font-mono-tabular">
                <span>{act.actor}</span>
                <span aria-hidden="true">·</span>
                <span>{formatTimestamp(act.timestamp)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
