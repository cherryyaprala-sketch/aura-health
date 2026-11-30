import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  Download,
  Lock,
  LogOut,
  RotateCcw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { AuditEntry, FamilyMember } from '../types/aura';
import { calculateFreshness } from '../lib/clinicalSafety';
import { DEMO_REFERENCE_DATE } from '../data/demoFamily';

interface SettingsViewProps {
  members: FamilyMember[];
  auditLog: AuditEntry[];
  onToggleEmergencyEnabled: (memberId: string) => void;
  onChangePermission: (memberId: string, role: FamilyMember['permissionRole']) => void;
  onExportJson: () => void;
  onResetDemoData: () => void;
  userEmail?: string | null;
  isDemoMode?: boolean;
  onSignOut?: () => void;
  onOpenAuth?: () => void;
}

interface GemmaBrainStatus {
  model: string;
  backend: string;
  endpoint: string;
  runtimeMode: 'cloud-gemini' | 'local-gemma4' | 'deterministic-fallback';
}

export function SettingsView({
  members,
  auditLog,
  onToggleEmergencyEnabled,
  onChangePermission,
  onExportJson,
  onResetDemoData,
  userEmail,
  isDemoMode,
  onSignOut,
  onOpenAuth,
}: SettingsViewProps) {
  const [brainStatus, setBrainStatus] = useState<GemmaBrainStatus>({
    model: 'gemma4:e4b',
    backend: 'ollama',
    endpoint: 'http://127.0.0.1:11434',
    runtimeMode: 'deterministic-fallback',
  });

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && data.model) {
          const mode: GemmaBrainStatus['runtimeMode'] =
            data.runtimeMode === 'cloud-gemini'
              ? 'cloud-gemini'
              : data.runtimeMode === 'local-gemma4'
                ? 'local-gemma4'
                : 'deterministic-fallback';
          setBrainStatus({
            model: String(data.model),
            backend: String(data.backend || 'ollama'),
            endpoint: String(data.endpoint || 'http://127.0.0.1:11434'),
            runtimeMode: mode,
          });
        }
      })
      .catch(() => {
        // Keep deterministic fallback status quietly
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1B2422]">Settings &amp; Privacy</h1>
        <p className="mt-1 text-[16px] text-[#485652]">
          Manage emergency profile availability, family access roles, data freshness, and runtime mode status.
        </p>
      </div>

      {/* Synthetic Demo & Safety Notice */}
      <section className="rounded-2xl border border-[#176B61]/30 bg-[#E8F2F0] p-5 flex items-start gap-3 shadow-xs">
        <ShieldCheck className="h-6 w-6 text-[#176B61] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-sm text-[#0F4B44] space-y-1">
          <p className="font-bold text-[15px]">Prototype Demonstration &amp; Product Safety Statement</p>
          <p>
            All family names, prescriptions, and lab reports in this preview are synthetic demo records. AURA Health is a health-information organization and care-coordination tool—it does not independently diagnose disease, prescribe medicines, or recommend dosage changes. No external API keys are required or used.
          </p>
        </div>
      </section>

      {/* Caregiver Account & Database Connection */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#176B61]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[#1B2422]">Caregiver Account &amp; Supabase Backend</h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
              userEmail
                ? 'bg-[#E8F2F0] text-[#0F4B44]'
                : 'bg-[#FEF3C7] text-[#92400E]'
            }`}
          >
            {userEmail ? 'Authenticated Session' : 'Demo Mode (Synthetic Data)'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl border border-[#E3DFD5] bg-[#FBFBF9] p-3.5 space-y-1">
            <span className="text-xs font-semibold text-[#667672] uppercase tracking-wider">Signed-in Identity</span>
            <p className="font-medium text-[#1B2422]">{userEmail || 'Demo Caregiver Session'}</p>
            <p className="text-xs text-[#485652]">
              {userEmail
                ? 'Row-Level Security (RLS) policies isolate family access in PostgreSQL.'
                : 'Using synthetic in-memory demo records. No cloud mutations executed.'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E3DFD5] bg-[#FBFBF9] p-3.5 space-y-1">
            <span className="text-xs font-semibold text-[#667672] uppercase tracking-wider">Cloud Data Source</span>
            <div className="flex items-center gap-1.5 font-medium text-[#1B2422]">
              <Database className="h-4 w-4 text-[#176B61]" />
              <span>Tokyo Supabase PostgreSQL</span>
            </div>
            <p className="text-xs text-[#485652]">
              16 tables mapped, private storage bucket <code>aura-health-documents</code>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {userEmail && onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#E3DFD5] bg-white px-4 py-2 text-sm font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out of Caregiver Session</span>
            </button>
          ) : onOpenAuth ? (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#176B61] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12564E] shadow-xs transition-colors"
            >
              <span>Connect Caregiver Account</span>
            </button>
          ) : null}
        </div>
      </section>

      {/* AI Runtime & Deterministic Fallback Status */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-[#176B61]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[#1B2422]">AI Runtime &amp; Fallback Status (Zero API Keys)</h2>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold ${
              brainStatus.runtimeMode === 'cloud-gemini'
                ? 'bg-[#E8F2F0] text-[#0F4B44]'
                : brainStatus.runtimeMode === 'local-gemma4'
                  ? 'bg-[#E0E7FF] text-[#3730A3]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
            }`}
          >
            {brainStatus.runtimeMode === 'cloud-gemini'
              ? `Active: Cloud Google GenAI (${brainStatus.model})`
              : brainStatus.runtimeMode === 'local-gemma4'
                ? `Active: Local Gemma 4 (${brainStatus.model})`
                : 'Active: Deterministic Grounded Fallback (AI offline)'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#E3DFD5] bg-[#FBFBF9] p-3.5 text-xs">
          <div>
            <p className="text-[#667672]">Active Runtime Mode</p>
            <p className="font-semibold text-[#1B2422] mt-0.5">
              {brainStatus.runtimeMode === 'cloud-gemini'
                ? 'Cloud Google GenAI'
                : brainStatus.runtimeMode === 'local-gemma4'
                  ? 'Local Gemma 4 Gateway'
                  : 'Deterministic Grounded Fallback'}
            </p>
          </div>
          <div>
            <p className="text-[#667672]">Configured Model</p>
            <p className="font-mono font-medium text-[#1B2422] mt-0.5 truncate">
              {brainStatus.backend} · {brainStatus.model}
            </p>
          </div>
          <div>
            <p className="text-[#667672]">Configured Endpoint</p>
            <p className="font-mono font-medium text-[#1B2422] mt-0.5 truncate">
              {brainStatus.endpoint}
            </p>
          </div>
        </div>

        <p className="text-sm text-[#485652] leading-relaxed">
          {brainStatus.runtimeMode === 'cloud-gemini'
            ? `Connected to Google Cloud GenAI (${brainStatus.model}) with multimodal document support. Safety intent gating and human-in-the-loop review remain enforced.`
            : brainStatus.runtimeMode === 'local-gemma4'
              ? `Connected to Gemma 4 (${brainStatus.model}) over local ${brainStatus.backend} without API keys. Safety intent gating and human-in-the-loop review remain enforced.`
              : 'No live cloud or local AI runtime is reachable at the configured endpoint, so AURA is currently running on its deterministic grounded fallback engine and deterministic text parser—never claiming AI is active and never fabricating clinical facts.'}
        </p>
      </section>

      {/* Emergency Profile Availability & Freshness */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 space-y-4 shadow-xs">
        <div>
          <h2 className="text-lg font-semibold text-[#1B2422]">Emergency Profile &amp; Data Freshness</h2>
          <p className="text-sm text-[#485652]">
            Choose which family profiles stay cached for instant 1-tap access in Emergency Mode.
          </p>
        </div>

        <div className="divide-y divide-[#E3DFD5]">
          {members.map((m) => {
            const freshness = calculateFreshness(
              m.lastVerifiedAt,
              m.allergyStatus === 'unknown_needs_confirmation',
              DEMO_REFERENCE_DATE
            );
            return (
              <div
                key={m.id}
                className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="text-[16px] font-semibold text-[#1B2422]">
                    {m.fullName} ({m.familyRoleLabel})
                  </p>
                  <p className="text-sm text-[#485652] tabular-nums">
                    Freshness: <strong>{freshness.label}</strong> · Verified {m.lastVerifiedAt}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label={`Permission role for ${m.fullName}`}
                    value={m.permissionRole}
                    onChange={(e) =>
                      onChangePermission(m.id, e.target.value as FamilyMember['permissionRole'])
                    }
                    className="min-h-[40px] rounded-xl border border-[#C9C6BC] bg-white px-3 text-sm text-[#1B2422]"
                  >
                    <option value="Caregiver (Full Edit)">Caregiver (Full Edit)</option>
                    <option value="Member (View & Add)">Member (View & Add)</option>
                    <option value="Viewer (Read Only)">Viewer (Read Only)</option>
                  </select>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={m.emergencyEnabled}
                    onClick={() => onToggleEmergencyEnabled(m.id)}
                    className={`min-h-[40px] rounded-xl border px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                      m.emergencyEnabled
                        ? 'border-[#176B61] bg-[#E8F2F0] text-[#0F4B44]'
                        : 'border-[#E3DFD5] bg-[#FBFBF9] text-[#485652]'
                    }`}
                  >
                    {m.emergencyEnabled ? 'Emergency Card: On' : 'Emergency Card: Off'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Security & Audit Log */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex items-center gap-2">
          <Lock className="h-5 w-5 text-[#176B61]" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[#1B2422]">Privacy &amp; Safety Activity Log</h2>
        </div>

        <div className="divide-y divide-[#E3DFD5]">
          {auditLog.slice(0, 6).map((entry) => (
            <div key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div>
                <p className="font-medium text-[#1B2422]">{entry.action}</p>
                <p className="text-xs text-[#667672] tabular-nums">
                  {entry.timestamp} · {entry.actor} · {entry.scope}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4B44] self-start sm:self-center">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{entry.outcome}</span>
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Export & Demo Reset */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div>
          <h2 className="text-lg font-semibold text-[#1B2422]">Demo Data Controls</h2>
          <p className="text-sm text-[#485652]">
            Download the synthetic family vault as JSON or reset all changes back to initial state.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E3DFD5] bg-white px-4 py-2 text-sm font-semibold text-[#1B2422] hover:bg-[#F3F1EC] transition-colors"
          >
            <Download className="h-4 w-4 text-[#176B61]" aria-hidden="true" />
            <span>Export Vault JSON</span>
          </button>

          <button
            type="button"
            onClick={onResetDemoData}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2] transition-colors"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset Demo Data</span>
          </button>
        </div>
      </section>
    </div>
  );
}
