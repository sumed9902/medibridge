import React, { useMemo, useState } from 'react';
import { ArrowRight, Building2, MapPin } from 'lucide-react';
import { AppState } from '../types';
import { calculateStockPrediction } from '../utils/calculations';
import { StatusLabel } from './SharedUI';

interface NetworkMapViewProps {
  state: AppState;
  onGoToInventory: () => void;
  onGoToTransfers: () => void;
}

export function NetworkMapView({
  state,
  onGoToInventory,
  onGoToTransfers,
}: NetworkMapViewProps) {
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>(
    state.activeFacilityId || state.facilities[0]?.id
  );

  const facilityStats = useMemo(() => {
    return state.facilities.map((fac) => {
      const batches = state.batches.filter((b) => b.facilityId === fac.id);
      let surplus = 0;
      let critical = 0;
      let warning = 0;
      batches.forEach((b) => {
        const p = calculateStockPrediction(b);
        if (p.isSurplus) surplus++;
        if (p.classification === 'Critical') critical++;
        else if (p.classification === 'Warning') warning++;
      });
      return {
        facility: fac,
        totalBatches: batches.length,
        surplus,
        shortages: critical + warning,
        critical,
      };
    });
  }, [state.facilities, state.batches]);

  const facilityMap = useMemo(
    () => new Map(state.facilities.map((f) => [f.id, f])),
    [state.facilities]
  );

  const activeRoutes = useMemo(() => {
    return state.transfers
      .filter((t) => t.status !== 'Rejected')
      .map((t) => ({
        transfer: t,
        source: facilityMap.get(t.sourceFacilityId),
        target: facilityMap.get(t.targetFacilityId),
      }))
      .filter((r) => r.source && r.target);
  }, [state.transfers, facilityMap]);

  const selectedStat =
    facilityStats.find((s) => s.facility.id === selectedFacilityId) ||
    facilityStats[0];

  const selectedTransfers = state.transfers.filter(
    (t) =>
      t.sourceFacilityId === selectedStat?.facility.id ||
      t.targetFacilityId === selectedStat?.facility.id
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Regional Demo Network Overview
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Schematic spatial view of participating fictional facilities, surplus/shortage posture, and simulated transfer corridors.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Visual Schematic Map Panel */}
        <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <MapPin className="w-4 h-4 text-teal-700" />
              <span>Fictional Regional Sector Schematic (Demo Coordinates)</span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-600 inline-block" />
                Net Surplus
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                Active Shortage
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
                Critical Alert
              </span>
            </div>
          </div>

          <div className="relative mt-4 flex-1 min-h-[380px] bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="xMidYMid meet"
              className="w-full h-full min-h-[380px]"
              role="img"
              aria-label="Fictional hospital network grid map"
            >
              {/* Subtle Sector Grid Lines */}
              {[20, 40, 60, 80].map((pos) => (
                <g key={pos}>
                  <line
                    x1={pos}
                    y1={0}
                    x2={pos}
                    y2={100}
                    stroke="#e2e8f0"
                    strokeWidth="0.3"
                  />
                  <line
                    x1={0}
                    y1={pos}
                    x2={100}
                    y2={pos}
                    stroke="#e2e8f0"
                    strokeWidth="0.3"
                  />
                </g>
              ))}

              {/* Active Transfer Corridor Lines */}
              {activeRoutes.map(({ transfer, source, target }) => {
                if (!source || !target) return null;
                const isCompleted = transfer.status === 'Received';
                const isInTransit =
                  transfer.status === 'Dispatched' ||
                  transfer.status === 'Approved';
                return (
                  <line
                    key={transfer.id}
                    x1={source.mapX}
                    y1={source.mapY}
                    x2={target.mapX}
                    y2={target.mapY}
                    stroke={
                      isCompleted
                        ? '#059669'
                        : isInTransit
                        ? '#0f766e'
                        : '#94a3b8'
                    }
                    strokeWidth={isInTransit ? '0.65' : '0.45'}
                    strokeDasharray={isCompleted ? undefined : '1.5 1.2'}
                    opacity={0.75}
                  />
                );
              })}

              {/* Facility Nodes */}
              {facilityStats.map((stat) => {
                const { facility, critical, shortages, surplus } = stat;
                const isSelected = facility.id === selectedStat?.facility.id;
                const nodeColor =
                  critical > 0
                    ? '#dc2626'
                    : shortages > 0
                    ? '#d97706'
                    : surplus > 0
                    ? '#0d9488'
                    : '#475569';

                return (
                  <g
                    key={facility.id}
                    onClick={() => setSelectedFacilityId(facility.id)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        cx={facility.mapX}
                        cy={facility.mapY}
                        r={5.2}
                        fill="none"
                        stroke="#0f766e"
                        strokeWidth="0.6"
                      />
                    )}
                    <circle
                      cx={facility.mapX}
                      cy={facility.mapY}
                      r={3.2}
                      fill={nodeColor}
                      stroke="#ffffff"
                      strokeWidth="0.8"
                    />
                    <text
                      x={facility.mapX}
                      y={facility.mapY + 6.4}
                      textAnchor="middle"
                      fontSize="2.8"
                      fontWeight="600"
                      fill="#0f172a"
                    >
                      {facility.code}
                    </text>
                    <text
                      x={facility.mapX}
                      y={facility.mapY + 9.2}
                      textAnchor="middle"
                      fontSize="2.2"
                      fill="#475569"
                    >
                      {facility.sector}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* Facility Inspector Panel */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-5">
          {selectedStat && (
            <>
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-mono-tabular text-slate-500">
                      {selectedStat.facility.code} · {selectedStat.facility.sector}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      {selectedStat.facility.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {selectedStat.facility.facilityType} · {selectedStat.facility.bedCount} beds (Demo)
                    </p>
                  </div>
                  <Building2 className="w-5 h-5 text-teal-700 shrink-0" />
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-lg font-bold text-slate-900 font-mono-tabular">
                      {selectedStat.totalBatches}
                    </div>
                    <div className="text-[11px] text-slate-500">Batches</div>
                  </div>
                  <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-2.5">
                    <div className="text-lg font-bold text-teal-800 font-mono-tabular">
                      {selectedStat.surplus}
                    </div>
                    <div className="text-[11px] text-teal-700">Surplus</div>
                  </div>
                  <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-2.5">
                    <div className="text-lg font-bold text-amber-800 font-mono-tabular">
                      {selectedStat.shortages}
                    </div>
                    <div className="text-[11px] text-amber-700">Shortages</div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <div>
                    <span className="font-semibold text-slate-800">Coordinator:</span>{' '}
                    {selectedStat.facility.coordinator}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-800">Contact:</span>{' '}
                    {selectedStat.facility.contactExt}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <h3 className="text-xs font-bold text-slate-900">
                    Facility Transfer Activity ({selectedTransfers.length})
                  </h3>
                  {selectedTransfers.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No active transfers linked to this facility.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {selectedTransfers.map((tr) => {
                        const isOutgoing =
                          tr.sourceFacilityId === selectedStat.facility.id;
                        return (
                          <div
                            key={tr.id}
                            className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-900">
                                {isOutgoing ? 'Outgoing' : 'Incoming'} · {tr.genericName}
                              </span>
                              <StatusLabel
                                tone={
                                  tr.status === 'Received'
                                    ? 'success'
                                    : tr.status === 'Rejected'
                                    ? 'danger'
                                    : 'teal'
                                }
                                text={tr.status}
                              />
                            </div>
                            <div className="text-slate-500 font-mono-tabular">
                              {tr.quantity} {tr.unit} · {tr.id}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onGoToInventory}
                  className="flex-1 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  View Inventory
                </button>
                <button
                  type="button"
                  onClick={onGoToTransfers}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
                >
                  <span>Transfers</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Quick Facility Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {facilityStats.map((stat) => (
          <button
            key={stat.facility.id}
            type="button"
            onClick={() => setSelectedFacilityId(stat.facility.id)}
            className={`text-left p-4 rounded-xl border transition-colors ${
              stat.facility.id === selectedStat?.facility.id
                ? 'border-teal-700 bg-teal-50/40'
                : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-mono-tabular">{stat.facility.code}</span>
              <span>{stat.facility.sector}</span>
            </div>
            <div className="text-sm font-bold text-slate-900 mt-1">
              {stat.facility.name}
            </div>
            <div className="mt-2 flex items-center gap-3 text-xs font-mono-tabular">
              <span className="text-teal-700 font-semibold">
                {stat.surplus} surplus
              </span>
              <span className="text-slate-300">·</span>
              <span
                className={
                  stat.critical > 0
                    ? 'text-red-700 font-semibold'
                    : stat.shortages > 0
                    ? 'text-amber-700 font-semibold'
                    : 'text-slate-600'
                }
              >
                {stat.shortages} shortages
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
