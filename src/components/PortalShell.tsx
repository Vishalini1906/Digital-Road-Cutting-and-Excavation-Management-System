import React, { useState } from 'react';
import { Globe, LogOut, Menu, RotateCcw, X } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { BALLARI_CREST_IMAGE } from '../data/demoData';
import { NotificationBell } from './NotificationBell';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface PortalShellProps {
  portalTitle: string;
  portalSubtitle: string;
  navItems: SidebarNavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  onBackToLanding: () => void;
  children: React.ReactNode;
}

export function PortalShell({
  portalTitle,
  portalSubtitle,
  navItems,
  activeTab,
  onSelectTab,
  onBackToLanding,
  children,
}: PortalShellProps) {
  const {
    currentUser,
    isDemoMode,
    configMessage,
    liveError,
    logout,
    resetDemoData,
    departments,
  } = usePortal();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const userDept = currentUser?.department_id
    ? departments.find((d) => d.id === currentUser.department_id)?.name
    : null;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <img
            src={BALLARI_CREST_IMAGE}
            alt="BCMC Seal"
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded object-contain bg-white shrink-0"
          />
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-slate-900 truncate">{portalTitle}</p>
            <p className="text-[11px] text-slate-500 truncate">{portalSubtitle}</p>
          </div>
        </div>

        <nav aria-label="Portal sections" className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#0F3A6E] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-2">
          <div className="text-xs">
            <p className="font-semibold text-slate-900 truncate">{currentUser?.full_name}</p>
            <p className="text-[11px] text-slate-500 truncate">
              {userDept ?? currentUser?.organization_name ?? currentUser?.role}
            </p>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onBackToLanding}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Public Site</span>
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                onBackToLanding();
              }}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle portal menu"
                className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-700"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 truncate">
                  {portalTitle} / {navItems.find((n) => n.id === activeTab)?.label}
                </p>
                <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                  {navItems.find((n) => n.id === activeTab)?.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {isDemoMode && (
                <button
                  type="button"
                  onClick={resetDemoData}
                  title="Reset demo records back to initial seed"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset Demo Data</span>
                </button>
              )}
              <NotificationBell />
            </div>
          </div>

          {/* Mobile Nav Drawer */}
          {mobileMenuOpen && (
            <nav aria-label="Mobile portal navigation" className="mt-3 space-y-1 border-t border-slate-200 pt-3 lg:hidden">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold ${
                      active ? 'bg-[#0F3A6E] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                  </button>
                );
              })}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={onBackToLanding}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
                >
                  Public Site
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    onBackToLanding();
                  }}
                  className="flex-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700"
                >
                  Sign Out
                </button>
              </div>
            </nav>
          )}
        </header>

        {/* Honest Configuration / DEMO DATA / Live Error Banners */}
        {liveError && !isDemoMode && (
          <div
            role="alert"
            className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-900 sm:px-6"
          >
            <strong>Database Sync Error:</strong> {liveError}
          </div>
        )}
        {(isDemoMode || configMessage) && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:px-6 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>DEMO DATA MODE:</strong>{' '}
              {configMessage ??
                'Displaying seeded municipal records & simulated GPS positions for demonstration.'}
            </span>
            <span className="font-mono-tabular text-[11px] text-amber-800">
              Active User: {currentUser?.email}
            </span>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
