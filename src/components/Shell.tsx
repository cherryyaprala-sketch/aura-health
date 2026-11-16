import React from 'react';
import {
  FileText,
  Home,
  LogOut,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import type { AppTab } from '../types/aura';

interface ShellProps {
  activeTab: AppTab;
  onNavigate: (tab: AppTab) => void;
  onOpenEmergency: () => void;
  pendingCount: number;
  toastMessage: string | null;
  onDismissToast: () => void;
  userEmail?: string | null;
  isDemoMode?: boolean;
  onSignOut?: () => void;
  onOpenAuth?: () => void;
  children: React.ReactNode;
}

const DESKTOP_NAV: Array<{ id: AppTab; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'family', label: 'Family' },
  { id: 'records', label: 'Records' },
  { id: 'medicines', label: 'Medicines' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'ask', label: 'Ask AURA' },
];

const MOBILE_NAV: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'family', label: 'Family', icon: Users },
  { id: 'records', label: 'Records', icon: FileText },
  { id: 'ask', label: 'Ask', icon: Search },
];

export function Shell({
  activeTab,
  onNavigate,
  onOpenEmergency,
  pendingCount,
  toastMessage,
  onDismissToast,
  userEmail,
  isDemoMode,
  onSignOut,
  onOpenAuth,
  children,
}: ShellProps) {
  const isNavActive = (id: AppTab) => {
    if (activeTab === 'member' && id === 'family') return true;
    if (activeTab === 'doctor_brief' && id === 'family') return true;
    return activeTab === id;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F4] text-[#1E2725]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#176B61] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>

      {/* Top Navigation Bar (Strict 3-zone layout, <=56px mobile height) */}
      <header className="sticky top-0 z-30 border-b border-[#E2E0D8] bg-[#FFFFFF]/95 backdrop-blur-sm no-print">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 rounded-lg py-1 pr-2 focus-visible:outline-2"
            aria-label="AURA Health Home"
          >
            <span className="font-['Plus_Jakarta_Sans'] text-lg font-bold tracking-tight text-[#1E2725]">
              AURA Health
            </span>
          </button>

          {/* Zone 2: Desktop Primary Links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
            {DESKTOP_NAV.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-[#176B61]'
                      : 'text-[#52605C] hover:text-[#1E2725]'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  {item.label}
                  {item.id === 'records' && pendingCount > 0 && (
                    <span className="ml-1.5 inline-flex items-center justify-center rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-semibold text-[#92400E] tabular-nums">
                      {pendingCount}
                    </span>
                  )}
                  {active && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#176B61]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Caregiver Account, Settings & High-Priority Emergency Action */}
          <div className="flex items-center gap-2 shrink-0">
            {userEmail ? (
              <div className="hidden sm:flex items-center gap-1.5 rounded-xl border border-[#E2E0D8] bg-[#F7F7F4] px-2.5 py-1.5 text-xs text-[#1E2725]">
                <User className="h-3.5 w-3.5 text-[#176B61]" />
                <span className="max-w-[120px] truncate font-medium">{userEmail}</span>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="ml-1 text-[#6D7A76] hover:text-[#B91C1C] p-0.5 rounded transition-colors"
                    title="Sign Out"
                    aria-label="Sign out of caregiver session"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ) : isDemoMode && onOpenAuth ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-[#C9C6BC] bg-[#F7F7F4] px-2.5 py-1.5 text-xs font-semibold text-[#1E2725] hover:bg-[#F0EFEA] transition-colors"
                title="Connect Supabase Caregiver Account"
              >
                <Sparkles className="h-3 w-3 text-[#B45309]" />
                <span>Demo Mode</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border px-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'border-[#176B61] bg-[#E8F2F0] text-[#0F4B44]'
                  : 'border-[#E2E0D8] bg-white text-[#52605C] hover:text-[#1E2725] hover:border-[#C9C6BC]'
              }`}
              aria-label="Settings and Privacy"
              title="Settings & Privacy"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span className="hidden lg:inline ml-1.5">Privacy</span>
            </button>

            <button
              type="button"
              onClick={onOpenEmergency}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#991B1B] whitespace-nowrap shrink-0"
              aria-label="Open Emergency Mode"
            >
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Emergency</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main id="main-content" className="flex-1 pb-24 md:pb-12">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Subtle Prototype Disclosure Footer (Desktop) */}
      <footer className="hidden md:block border-t border-[#E2E0D8] bg-[#F7F7F4] py-4 text-xs text-[#6D7A76] no-print">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 lg:px-8">
          <span>AURA Health · Synthetic family demonstration records only — not for clinical diagnosis or prescribing.</span>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="text-[#176B61] hover:underline font-medium"
          >
            Privacy & Safety Controls
          </button>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation (64px height, 4 clear touch targets) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#E2E0D8] bg-[#FFFFFF]/95 backdrop-blur-sm md:hidden no-print"
        aria-label="Mobile navigation"
      >
        <div className="grid h-16 grid-cols-4 items-center px-1">
          {MOBILE_NAV.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-medium transition-colors ${
                  active ? 'text-[#176B61]' : 'text-[#52605C] hover:text-[#1E2725]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.label}</span>
                {item.id === 'records' && pendingCount > 0 && (
                  <span
                    className="absolute top-1.5 right-5 inline-flex h-4 min-w-[16px] items-center justify-center rounded bg-[#FEF3C7] px-1 text-[10px] font-bold text-[#92400E] tabular-nums"
                    aria-label={`${pendingCount} pending reviews`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Accessible Non-Blocking Toast Banner */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:max-w-md z-50 flex items-center justify-between gap-3 rounded-xl border border-[#1E2725] bg-[#1E2725] px-4 py-3 text-sm text-white shadow-lg no-print"
        >
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={onDismissToast}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#E8F2F0] hover:bg-white/10 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
