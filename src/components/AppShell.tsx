import React, { useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Building2,
  LayoutDashboard,
  MapPin,
  Menu,
  Package,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Facility, NavPage, UserRole } from '../types';
import { MediBridgeLogo } from './SharedUI';

interface AppShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  role: UserRole;
  onSwitchRole: (role: UserRole) => void;
  facilities: Facility[];
  activeFacilityId: string;
  onChangeFacility: (facilityId: string) => void;
  onRequestResetDemo: () => void;
  onExitToWelcome: () => void;
  pendingApprovalCount: number;
  urgentAlertCount: number;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Medicine Inventory', icon: Package },
  { id: 'matching', label: 'Smart Matching', icon: Sparkles },
  { id: 'predictions', label: 'Shortage Predictions', icon: Activity },
  { id: 'safety', label: 'Safety Verification', icon: ShieldCheck },
  { id: 'transfers', label: 'Transfer Workflow', icon: ArrowLeftRight },
  { id: 'map', label: 'Network Map', icon: MapPin },
  { id: 'analytics', label: 'Impact Analytics', icon: BarChart3 },
  { id: 'admin', label: 'Admin Console', icon: Building2 },
];

export function AppShell({
  activePage,
  onNavigate,
  role,
  onSwitchRole,
  facilities,
  activeFacilityId,
  onChangeFacility,
  onRequestResetDemo,
  onExitToWelcome,
  pendingApprovalCount,
  urgentAlertCount,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);
  const activeFacility = facilities.find((f) => f.id === activeFacilityId);

  const handleNavClick = (page: NavPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
        <button
          type="button"
          onClick={onExitToWelcome}
          className="text-left focus-visible:outline-2 focus-visible:outline-teal-600 rounded"
          title="Return to Welcome Screen"
        >
          <MediBridgeLogo size="sm" />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
        <div className="text-xs font-semibold text-slate-500">Demo View Mode</div>
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => onSwitchRole('hospital')}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              role === 'hospital'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hospital User
          </button>
          <button
            type="button"
            onClick={() => {
              onSwitchRole('admin');
              if (activePage === 'dashboard') {
                onNavigate('admin');
              }
            }}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              role === 'admin'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Network Admin
          </button>
        </div>

        {role === 'hospital' ? (
          <div>
            <label htmlFor="sidebar-facility" className="sr-only">
              Active Hospital Facility
            </label>
            <select
              id="sidebar-facility"
              value={activeFacilityId}
              onChange={(e) => onChangeFacility(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              {facilities.map((fac) => (
                <option key={fac.id} value={fac.id}>
                  {fac.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="text-xs text-slate-600 px-1">
            Viewing all {facilities.length} participating demo facilities
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          const badgeCount =
            item.id === 'transfers'
              ? pendingApprovalCount
              : item.id === 'safety'
              ? urgentAlertCount
              : 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left ${
                isActive
                  ? 'bg-teal-50 text-teal-800 font-semibold'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-teal-700' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {badgeCount > 0 && (
                <span className="text-xs font-mono-tabular font-semibold text-slate-600 shrink-0">
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-2">
        <button
          type="button"
          onClick={onRequestResetDemo}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Demo Data</span>
        </button>
        <p className="text-[11px] text-slate-500 text-center leading-snug">
          Demonstration Prototype · Simulated Data Only
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="truncate">
                    {role === 'admin'
                      ? 'Network Administrator'
                      : activeFacility?.name || 'Hospital User'}
                  </span>
                  <span aria-hidden="true">/</span>
                  <span className="font-medium text-slate-800 truncate">
                    {currentNav?.label}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('matching')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Run Smart Matching
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
