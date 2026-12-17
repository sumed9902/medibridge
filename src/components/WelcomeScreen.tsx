import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
} from 'lucide-react';
import { Facility, UserRole } from '../types';
import { DemoSafetyNotice, MediBridgeLogo } from './SharedUI';

interface WelcomeScreenProps {
  facilities: Facility[];
  initialRole: UserRole;
  initialFacilityId: string;
  onEnterDemo: (role: UserRole, facilityId: string) => void;
}

export function WelcomeScreen({
  facilities,
  initialRole,
  initialFacilityId,
  onEnterDemo,
}: WelcomeScreenProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>(initialRole);
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>(initialFacilityId);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
          <MediBridgeLogo size="md" />
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Demonstration Prototype · Fictional Hospital Network
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="space-y-3">
              <p className="text-sm font-semibold text-teal-700 tracking-wide">
                Right Medicine. Right Place. Right Time.
              </p>
              <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-tight text-balance">
                Smart Medicine Inventory and Redistribution Coordination Network
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                MediBridge AI helps participating hospitals identify surplus medicine batches,
                forecast stock-out risks using transparent consumption math, verify batch safety,
                and coordinate human-approved inter-facility transfers before usable stock expires.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <Activity className="w-5 h-5 text-teal-700 mb-2" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">Shortage Intelligence</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Rule-based days-of-stock forecasting with clear stock-out dates.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <ShieldCheck className="w-5 h-5 text-teal-700 mb-2" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">Safety Gatekeeping</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Blocks expired, recalled, damaged, or storage-unverified batches automatically.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <SlidersHorizontal className="w-5 h-5 text-teal-700 mb-2" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">Human Approval</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Every suggested match requires authorised review and traceable sign-off.
                </p>
              </div>
            </div>

            <DemoSafetyNotice />
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col justify-between">
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Explore Interactive Demo</h2>
                <p className="text-sm text-slate-600 mt-1">
                  No account required. Choose a perspective to start exploring with seeded demo data.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block text-sm font-semibold text-slate-900">
                  Select Demo Role
                </label>

                <button
                  type="button"
                  onClick={() => setSelectedRole('hospital')}
                  className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3 ${
                    selectedRole === 'hospital'
                      ? 'border-teal-700 bg-teal-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <Stethoscope
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      selectedRole === 'hospital' ? 'text-teal-700' : 'text-slate-500'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Hospital User</div>
                    <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Manage local medicine batches, inspect safety checks, request matches, and track incoming/outgoing transfers.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRole('admin')}
                  className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3 ${
                    selectedRole === 'admin'
                      ? 'border-teal-700 bg-teal-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <Building2
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      selectedRole === 'admin' ? 'text-teal-700' : 'text-slate-500'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Network Administrator</div>
                    <div className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Oversee all 6 demo facilities, review transfer approval queues, manage safety alerts, and inspect system-wide impact.
                    </div>
                  </div>
                </button>
              </div>

              {selectedRole === 'hospital' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="welcome-facility-select"
                    className="block text-sm font-semibold text-slate-900"
                  >
                    Active Demo Facility
                  </label>
                  <select
                    id="welcome-facility-select"
                    value={selectedFacilityId}
                    onChange={(e) => setSelectedFacilityId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {facilities.map((fac) => (
                      <option key={fac.id} value={fac.id}>
                        {fac.name} ({fac.sector})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="pt-6 mt-6 border-t border-slate-200 space-y-3">
              <button
                type="button"
                onClick={() => onEnterDemo(selectedRole, selectedFacilityId)}
                className="w-full py-3 px-5 bg-teal-700 hover:bg-teal-800 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <span>Enter Demo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-xs text-center text-slate-500">
                All edits persist locally in your browser via localStorage.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
