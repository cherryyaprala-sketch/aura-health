import React, { useState } from 'react';
import {
  Calendar,
  FileText,
  HeartPulse,
  Home,
  LogOut,
  Menu,
  Pill,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import type { AppTab } from '../types/aura';
import { Button } from './ui/Button';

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isNavActive = (id: AppTab) => {
    if (activeTab === 'member' && id === 'family') return true;
    if (activeTab === 'doctor_brief' && id === 'family') return true;
    return activeTab === id;
  };

  const handleMobileNav = (tab: AppTab) => {
    setMobileMenuOpen(false);
    onNavigate(tab);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F4] text-[#1B2422]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[#176B61] focus:px-4 focus:py-2 focus:text-white focus:outline-none"
      >
        Skip to main content
      </a>

      {/* Top Navigation Bar: 3-zone layout with responsive tablet & mobile protection */}
      <header className="sticky top-0 z-30 border-b border-[#E3DFD5] bg-white/95 backdrop-blur-md no-print transition-colors">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Wordmark & Clinical Brand Motif */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 rounded-xl py-1 pr-2 focus-visible:outline-2 focus-visible:outline-[#176B61]"
            aria-label="AURA Health Home"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#176B61] text-white shadow-xs">
              <HeartPulse className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col">
              <span className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg font-bold tracking-tight text-[#1B2422] leading-none">
                AURA Health
              </span>
              <span className="text-[10px] font-medium text-[#485652] tracking-wider uppercase mt-0.5 hidden sm:inline">
                Family Health Memory
              </span>
            </div>
          </button>

          {/* Zone 2: Desktop Primary Links (Shown on desktop lg: 1024px+ to eliminate tablet header collision) */}
          <nav
            className="hidden lg:flex items-center gap-1.5 xl:gap-3"
            aria-label="Main navigation"
          >
            {DESKTOP_NAV.map((item) => {
              const active = isNavActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative px-3 py-2 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-[#E9F2F0] text-[#0E4841]'
                      : 'text-[#485652] hover:text-[#1B2422] hover:bg-[#F2EFEA]'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  <span>{item.label}</span>
                  {item.id === 'records' && pendingCount > 0 && (
                    <span className="ml-1.5 inline-flex items-center justify-center rounded-md bg-[#FEF3C7] px-1.5 py-0.2 text-[11px] font-bold text-[#92400E] tabular-nums border border-[#FDE68A]">
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Account, Settings & High-Priority Emergency Action */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Caregiver Account Status */}
            {userEmail ? (
              <div
                className="hidden xl:flex items-center gap-1.5 rounded-xl border border-[#E3DFD5] bg-[#F8F7F4] px-2.5 py-1.5 text-xs text-[#1B2422]"
                title={`Signed in as ${userEmail}`}
              >
                <User className="h-3.5 w-3.5 text-[#176B61]" />
                <span className="max-w-[110px] truncate font-medium">{userEmail}</span>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="ml-1 text-[#667772] hover:text-[#B91C1C] p-0.5 rounded transition-colors"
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
                className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-[#C9C4B7] bg-[#F8F7F4] px-2.5 py-1.5 text-xs font-semibold text-[#1B2422] hover:bg-[#F2EFEA] transition-colors"
                title="Connect Supabase Caregiver Account"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#B45309]" />
                <span>Demo Mode</span>
              </button>
            ) : null}

            {/* Privacy & Settings Button (Hidden on compact mobile <640px where it's cleanly in the bottom drawer) */}
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className={`hidden sm:inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border px-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'settings'
                  ? 'border-[#176B61] bg-[#E9F2F0] text-[#0E4841]'
                  : 'border-[#E3DFD5] bg-white text-[#485652] hover:text-[#1B2422] hover:bg-[#F2EFEA] hover:border-[#C9C4B7]'
              }`}
              aria-label="Settings and Privacy"
              title="Settings & Privacy"
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span className="hidden xl:inline ml-1.5">Settings</span>
            </button>

            {/* Global Emergency Button (Never truncated on 390px mobile) */}
            <Button
              variant="emergency"
              size="md"
              onClick={onOpenEmergency}
              icon={<ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />}
              className="font-bold tracking-tight shadow-sm px-3 sm:px-4"
              aria-label="Open Emergency Mode"
            >
              <span>Emergency</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main id="main-content" className="flex-1 pb-24 lg:pb-12">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      {/* Subtle Prototype Disclosure Footer (Desktop) */}
      <footer className="hidden lg:block border-t border-[#E3DFD5] bg-[#F8F7F4] py-4 text-xs text-[#667772] no-print">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 lg:px-8">
          <span>
            AURA Health · Synthetic family demonstration records only — not for clinical diagnosis or prescribing.
          </span>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="text-[#176B61] hover:underline font-semibold"
          >
            Privacy &amp; Safety Controls
          </button>
        </div>
      </footer>

      {/* Bottom Navigation (Active on tablet & mobile <1024px, 5 clear touch targets with 'More' drawer trigger) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#E3DFD5] bg-white/95 backdrop-blur-md lg:hidden no-print"
        aria-label="Mobile and tablet navigation"
      >
        <div className="grid h-16 grid-cols-5 items-center px-1">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-colors ${
              isNavActive('home') ? 'text-[#176B61]' : 'text-[#485652] hover:text-[#1B2422]'
            }`}
            aria-current={isNavActive('home') ? 'page' : undefined}
          >
            <Home className="h-5 w-5" aria-hidden="true" />
            <span>Home</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('family')}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-colors ${
              isNavActive('family') ? 'text-[#176B61]' : 'text-[#485652] hover:text-[#1B2422]'
            }`}
            aria-current={isNavActive('family') ? 'page' : undefined}
          >
            <Users className="h-5 w-5" aria-hidden="true" />
            <span>Family</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('records')}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-colors ${
              isNavActive('records') ? 'text-[#176B61]' : 'text-[#485652] hover:text-[#1B2422]'
            }`}
            aria-current={isNavActive('records') ? 'page' : undefined}
          >
            <FileText className="h-5 w-5" aria-hidden="true" />
            <span>Records</span>
            {pendingCount > 0 && (
              <span
                className="absolute top-1.5 right-3.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FEF3C7] px-1 text-[10px] font-bold text-[#92400E] border border-[#FDE68A] tabular-nums"
                aria-label={`${pendingCount} pending reviews`}
              >
                {pendingCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ask')}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-colors ${
              isNavActive('ask') ? 'text-[#176B61]' : 'text-[#485652] hover:text-[#1B2422]'
            }`}
            aria-current={isNavActive('ask') ? 'page' : undefined}
          >
            <Search className="h-5 w-5" aria-hidden="true" />
            <span>Ask</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold transition-colors ${
              mobileMenuOpen || activeTab === 'medicines' || activeTab === 'timeline' || activeTab === 'settings'
                ? 'text-[#176B61]'
                : 'text-[#485652] hover:text-[#1B2422]'
            }`}
            aria-label="Open more navigation options"
            aria-expanded={mobileMenuOpen}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* Slide-Over Drawer for Tablet & Mobile (Ensures secondary destinations are fully discoverable) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end bg-black/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="More navigation destinations"
        >
          <div
            className="fixed inset-0"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 rounded-t-3xl border-t border-[#E3DFD5] bg-white p-5 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E3DFD5] pb-3">
              <div className="flex items-center gap-2">
                <HeartPulse className="h-5 w-5 text-[#176B61]" />
                <span className="font-['Plus_Jakarta_Sans'] font-bold text-base text-[#1B2422]">
                  Care Navigation
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E3DFD5] text-[#485652]"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => handleMobileNav('medicines')}
                className={`w-full flex items-center gap-3 rounded-xl p-3 text-left transition-colors ${
                  activeTab === 'medicines' ? 'bg-[#E9F2F0] text-[#0E4841]' : 'hover:bg-[#F8F7F4] text-[#1B2422]'
                }`}
              >
                <Pill className="h-5 w-5 text-[#176B61] shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Medicines &amp; Changes</p>
                  <p className="text-xs text-[#485652]">Active prescriptions, reconciliation &amp; omission checks</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('timeline')}
                className={`w-full flex items-center gap-3 rounded-xl p-3 text-left transition-colors ${
                  activeTab === 'timeline' ? 'bg-[#E9F2F0] text-[#0E4841]' : 'hover:bg-[#F8F7F4] text-[#1B2422]'
                }`}
              >
                <Calendar className="h-5 w-5 text-[#176B61] shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Health Timeline</p>
                  <p className="text-xs text-[#485652]">Chronological history of tests, visits &amp; vitals</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleMobileNav('settings')}
                className={`w-full flex items-center gap-3 rounded-xl p-3 text-left transition-colors ${
                  activeTab === 'settings' ? 'bg-[#E9F2F0] text-[#0E4841]' : 'hover:bg-[#F8F7F4] text-[#1B2422]'
                }`}
              >
                <Settings className="h-5 w-5 text-[#176B61] shrink-0" />
                <div>
                  <p className="text-sm font-semibold">Settings &amp; Privacy</p>
                  <p className="text-xs text-[#485652]">Caregiver account, Tokyo Supabase status &amp; audit log</p>
                </div>
              </button>
            </div>

            {/* Account Info & Emergency Launcher in Drawer */}
            <div className="border-t border-[#E3DFD5] pt-3 space-y-2.5">
              <Button
                variant="emergencySoft"
                size="md"
                fullWidth
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenEmergency();
                }}
                icon={<ShieldAlert className="h-4 w-4" />}
              >
                Open Emergency Health Card
              </Button>

              {userEmail ? (
                <div className="flex items-center justify-between rounded-xl border border-[#E3DFD5] bg-[#F8F7F4] p-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <User className="h-4 w-4 text-[#176B61] shrink-0" />
                    <span className="truncate font-medium text-[#1B2422]">{userEmail}</span>
                  </div>
                  {onSignOut && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onSignOut();
                      }}
                      className="text-[#991B1B] font-semibold hover:underline shrink-0 ml-2"
                    >
                      Sign Out
                    </button>
                  )}
                </div>
              ) : isDemoMode && onOpenAuth ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAuth();
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#C9C4B7] bg-[#F8F7F4] py-2.5 text-xs font-semibold text-[#1B2422]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#B45309]" />
                  <span>Connect Caregiver Account</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Accessible Non-Blocking Toast Banner */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 left-4 md:left-auto md:max-w-md z-50 flex items-center justify-between gap-3 rounded-2xl border border-[#1B2422] bg-[#1B2422] px-4 py-3 text-sm text-white shadow-lg no-print"
        >
          <span className="leading-snug">{toastMessage}</span>
          <button
            type="button"
            onClick={onDismissToast}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#E9F2F0] hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
