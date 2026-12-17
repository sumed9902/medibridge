import React, { useMemo, useState } from 'react';
import { ArrowRight, Calculator, Clock } from 'lucide-react';
import { AppState, StockClassification } from '../types';
import {
  calculateStockPrediction,
  formatShortDate,
} from '../utils/calculations';
import { InfoTooltip, StatusLabel } from './SharedUI';

interface PredictionsViewProps {
  state: AppState;
  onGoToMatching: () => void;
}

export function PredictionsView({ state, onGoToMatching }: PredictionsViewProps) {
  const [classFilter, setClassFilter] = useState<'All' | StockClassification>('All');
  const [facilityFilter, setFacilityFilter] = useState<string>('all');

  const facilityMap = useMemo(
    () => new Map(state.facilities.map((f) => [f.id, f])),
    [state.facilities]
  );

  const predictedItems = useMemo(() => {
    return state.batches
      .map((batch) => ({
        batch,
        facility: facilityMap.get(batch.facilityId),
        prediction: calculateStockPrediction(batch),
      }))
      .filter((item) => {
        if (facilityFilter !== 'all' && item.batch.facilityId !== facilityFilter) {
          return false;
        }
        if (
          classFilter !== 'All' &&
          item.prediction.classification !== classFilter
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.prediction.daysOfStock - b.prediction.daysOfStock);
  }, [state.batches, facilityMap, facilityFilter, classFilter]);

  const counts = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let healthy = 0;
    state.batches.forEach((b) => {
      const p = calculateStockPrediction(b);
      if (p.classification === 'Critical') critical++;
      else if (p.classification === 'Warning') warning++;
      else healthy++;
    });
    return { critical, warning, healthy };
  }, [state.batches]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Predictive Shortage Intelligence
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Transparent rule-based stock-out forecasting computed directly from current batch quantity and average daily consumption.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToMatching}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <span>Resolve Shortages via Matching</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Formula Reference Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Calculator className="w-5 h-5 text-teal-700 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <div className="text-sm font-bold text-slate-900">
              Calculation Rule: Days of Stock = Current Available Quantity ÷ Average Daily Consumption
            </div>
            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <strong className="text-red-700">Critical:</strong> ≤ 3 days remaining
              </span>
              <span>
                <strong className="text-amber-700">Warning:</strong> 4–7 days remaining
              </span>
              <span>
                <strong className="text-emerald-700">Healthy:</strong> &gt; 7 days remaining
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono-tabular shrink-0 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100">
          <div>
            <span className="text-red-700 font-semibold">{counts.critical}</span> Critical
          </div>
          <div>
            <span className="text-amber-700 font-semibold">{counts.warning}</span> Warning
          </div>
          <div>
            <span className="text-emerald-700 font-semibold">{counts.healthy}</span> Healthy
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(['All', 'Critical', 'Warning', 'Healthy'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setClassFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                classFilter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <select
          value={facilityFilter}
          onChange={(e) => setFacilityFilter(e.target.value)}
          aria-label="Filter predictions by facility"
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
        >
          <option value="all">All Facilities</option>
          {state.facilities.map((fac) => (
            <option key={fac.id} value={fac.id}>
              {fac.name}
            </option>
          ))}
        </select>
      </div>

      {/* Predictions List */}
      {predictedItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-900">
            No batches match this classification filter
          </p>
          <button
            type="button"
            onClick={() => {
              setClassFilter('All');
              setFacilityFilter('all');
            }}
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            Show all batches
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {predictedItems.map(({ batch, facility, prediction }) => {
            const barWidth =
              prediction.daysOfStock === Infinity
                ? 100
                : Math.min(100, Math.round((prediction.daysOfStock / 30) * 100));

            const barColor =
              prediction.classification === 'Critical'
                ? 'bg-red-600'
                : prediction.classification === 'Warning'
                ? 'bg-amber-500'
                : 'bg-teal-600';

            return (
              <div
                key={batch.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <StatusLabel
                        tone={
                          prediction.classification === 'Critical'
                            ? 'danger'
                            : prediction.classification === 'Warning'
                            ? 'warning'
                            : 'success'
                        }
                        text={`${prediction.classification} Stock Runway`}
                      />
                      <span aria-hidden="true">·</span>
                      <span>{facility?.name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{batch.batchNumber}</span>
                    </div>

                    <h2 className="text-base font-bold text-slate-900">
                      {batch.genericName}{' '}
                      <span className="font-medium text-slate-600">
                        {batch.strength} · {batch.dosageForm}
                      </span>
                    </h2>
                  </div>

                  <div className="flex items-center gap-6 shrink-0 font-mono-tabular">
                    <div>
                      <div className="text-xs text-slate-500">Days Remaining</div>
                      <div className="text-lg font-bold text-slate-900">
                        {prediction.daysOfStock === Infinity
                          ? 'No usage'
                          : `${prediction.daysOfStock} days`}
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-xs text-slate-500">
                        <Clock className="w-3 h-3" />
                        <span>Est. Stock-Out</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-800 mt-0.5">
                        {prediction.estimatedStockOutDate
                          ? formatShortDate(prediction.estimatedStockOutDate)
                          : 'N/A'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Runway Visual Bar */}
                <div className="space-y-1">
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.max(4, barWidth)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
                    <span>0 days</span>
                    <span>3d Critical</span>
                    <span>7d Warning</span>
                    <span>14d Safety Buffer</span>
                    <span>30d+</span>
                  </div>
                </div>

                {/* Transparent Math Explanation */}
                <div className="bg-slate-50 border border-slate-100 rounded-lg px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="text-slate-700 leading-relaxed">
                    <span className="font-semibold text-slate-900">How this was calculated:</span>{' '}
                    {prediction.explanationText}
                  </div>
                  <div className="font-mono-tabular text-slate-600 shrink-0 flex items-center gap-1">
                    <span>{prediction.formulaText}</span>
                    <InfoTooltip text="Rule-based deterministic formula using current batch stock and facility average daily consumption." />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
