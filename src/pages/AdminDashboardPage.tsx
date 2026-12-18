import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  CreditCard,
  Flag,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { Button, Card, Input } from '../components/ui/Primitives';
import {
  AdminFlagsTab,
  AdminMonetizationTab,
  AdminOpsTab,
  AdminOverviewData,
} from '../modules/admin/AdminOpsTabs';
import {
  adminApiRequest,
  clearAdminSessionToken,
  saveAdminSessionToken,
} from '../services/platformClient';
import { useAuthStore } from '../stores/useAuthStore';
import { useUiStore } from '../stores/useUiStore';

type AdminTab =
  | 'overview'
  | 'ai'
  | 'users'
  | 'monetization'
  | 'flags'
  | 'ops';

interface MfaStatusPayload {
  ok: boolean;
  adminEmail?: string;
  mfaVerified?: boolean;
  mfa?: {
    configured: boolean;
    source: 'env' | 'enrolled' | 'pending_setup';
    setupSecret?: string;
    otpauthUri?: string;
    previewCodeHint?: string;
  };
  message?: string;
}

export const AdminDashboardPage: React.FC = () => {
  const { user, isGuest } = useAuthStore();
  const { addToast } = useUiStore();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [forbiddenReason, setForbiddenReason] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mfaStatus, setMfaStatus] = useState<MfaStatusPayload | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [verifyingMfa, setVerifyingMfa] = useState(false);

  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  // Editable form mirrors
  const [quotasForm, setQuotasForm] = useState<AdminOverviewData['quotas'] | null>(null);
  const [flagsForm, setFlagsForm] = useState<AdminOverviewData['featureFlags'] | null>(null);
  const [maintForm, setMaintForm] = useState<AdminOverviewData['maintenance'] | null>(null);
  const [versionsForm, setVersionsForm] = useState<AdminOverviewData['appVersions'] | null>(null);
  const [creditAdjustMap, setCreditAdjustMap] = useState<Record<string, string>>({});

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const mfaRes = await adminApiRequest<MfaStatusPayload>('/mfa/status');
      if (mfaRes.status === 401 || mfaRes.status === 403) {
        setForbiddenReason(
          mfaRes.data.message || 'Administrator access is strictly restricted to verified admin accounts.'
        );
        setLoading(false);
        return;
      }
      if (mfaRes.status >= 500) {
        setLoadError(mfaRes.data.message || 'Admin API temporarily unavailable.');
        setLoading(false);
        return;
      }
      setForbiddenReason(null);
      setMfaStatus(mfaRes.data);

      if (!mfaRes.data.mfaVerified) {
        setData(null);
        setLoading(false);
        return;
      }

      const ovRes = await adminApiRequest<{ ok: boolean; message?: string } & AdminOverviewData>('/overview');
      if (ovRes.status === 200 && ovRes.data.ok) {
        setData(ovRes.data);
        setQuotasForm(ovRes.data.quotas);
        setFlagsForm(ovRes.data.featureFlags);
        setMaintForm(ovRes.data.maintenance);
        setVersionsForm(ovRes.data.appVersions);
      } else if (ovRes.status === 403) {
        clearAdminSessionToken();
        setMfaStatus((prev) => (prev ? { ...prev, mfaVerified: false } : prev));
      } else {
        setLoadError(ovRes.data.message || `Unexpected admin overview status (${ovRes.status}).`);
      }
    } catch {
      setLoadError('Could not reach admin API. Check your network connection and retry.');
      addToast({ title: 'Could not reach admin API', variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (!isGuest && user) {
      void loadOverview();
    } else {
      setLoading(false);
      setForbiddenReason('Sign in with an authorized administrator account to access the control panel.');
    }
  }, [isGuest, user, loadOverview]);

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyingMfa(true);
    try {
      const res = await adminApiRequest<{
        ok: boolean;
        adminSessionToken?: string;
        message?: string;
      }>('/mfa/verify', {
        method: 'POST',
        body: { code: totpCode.trim() },
      });
      if (res.status === 200 && res.data.ok && res.data.adminSessionToken) {
        saveAdminSessionToken(res.data.adminSessionToken);
        setTotpCode('');
        addToast({ title: 'Admin MFA session verified (30 min)', variant: 'success' });
        await loadOverview();
      } else {
        addToast({ title: res.data.message || 'Invalid 6-digit code', variant: 'error' });
      }
    } catch {
      addToast({ title: 'MFA verification failed due to a network error', variant: 'error' });
    } finally {
      setVerifyingMfa(false);
    }
  };

  const patchAdmin = async (
    key: string,
    path: string,
    body: unknown,
    successTitle: string
  ) => {
    setSavingKey(key);
    try {
      const res = await adminApiRequest<{ ok: boolean; message?: string }>(path, {
        method: 'PATCH',
        body,
      });
      if (res.status === 200 && res.data.ok) {
        addToast({ title: successTitle, variant: 'success' });
        await loadOverview();
      } else {
        addToast({ title: res.data.message || 'Update failed', variant: 'error' });
      }
    } catch {
      addToast({ title: 'Update failed — network error', variant: 'error' });
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Card className="p-8 text-center text-sm text-[var(--muted)]">
          Verifying administrator authorization...
        </Card>
      </div>
    );
  }

  if (forbiddenReason) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <Card className="p-8 text-center">
          <Lock className="mx-auto h-10 w-10 text-[var(--danger)]" />
          <h1 className="mt-4 font-display text-2xl text-[var(--ink)]">Restricted Admin Control Panel</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">{forbiddenReason}</p>
        </Card>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <Card className="p-8 text-center">
          <h1 className="font-display text-2xl text-[var(--ink)]">Unable to Load Admin Panel</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">{loadError}</p>
          <Button className="mt-5" onClick={() => void loadOverview()}>
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  // Admin Step-Up TOTP MFA Gate
  if (!mfaStatus?.mfaVerified || !data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <Card className="p-7">
          <div className="flex items-center gap-2.5 text-[var(--accent)]">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-semibold tracking-[0.08em] uppercase">
              Server-Verified Admin MFA
            </span>
          </div>
          <h1 className="mt-2 font-display text-2xl text-[var(--ink)]">
            Unlock Control Panel
          </h1>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            Signed in as <strong className="text-[var(--ink)]">{mfaStatus?.adminEmail}</strong>. Enter your 6-digit TOTP authenticator code to start a 30-minute audited admin session.
          </p>

          {mfaStatus?.mfa && !mfaStatus.mfa.configured && mfaStatus.mfa.setupSecret && (
            <div className="mt-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs">
              <div className="font-semibold text-[var(--ink)]">First-Run Authenticator Setup</div>
              <p className="mt-1 text-[var(--muted)]">
                Add this secret to Google Authenticator / Authy (or save it as{' '}
                <code className="font-mono">ADMIN_TOTP_SECRET</code> in server Secrets):
              </p>
              <div className="mt-2 break-all rounded-lg bg-[var(--surface)] px-3 py-2 font-mono text-[12px] text-[var(--ink)]">
                {mfaStatus.mfa.setupSecret}
              </div>
              {mfaStatus.mfa.previewCodeHint && (
                <div className="mt-2 text-[11px] text-[var(--accent-ink)]">
                  Preview current 30s code:{' '}
                  <button
                    type="button"
                    onClick={() => setTotpCode(mfaStatus.mfa?.previewCodeHint || '')}
                    className="cursor-pointer font-mono font-semibold underline"
                  >
                    {mfaStatus.mfa.previewCodeHint}
                  </button>{' '}
                  (shown in non-production preview only)
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleVerifyMfa} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
                6-digit TOTP code
              </label>
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="font-mono text-lg tracking-[0.25em]"
              />
            </div>
            <Button type="submit" className="w-full" disabled={verifyingMfa || totpCode.length !== 6}>
              <KeyRound className="h-4 w-4" />
              {verifyingMfa ? 'Verifying...' : 'Verify & Unlock Admin Panel'}
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'ai', label: 'AI & Quotas', icon: Cpu },
    { id: 'users', label: 'Users & Credits', icon: Users },
    { id: 'monetization', label: 'Templates & Billing', icon: CreditCard },
    { id: 'flags', label: 'Flags, Ads & Maint.', icon: Flag },
    { id: 'ops', label: 'Versions, Logs & Support', icon: Wrench },
  ];

  const totalExports = Object.values(data.metrics.resumeExports).reduce((a, b) => a + b, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.08em] text-[var(--accent)] uppercase">
            Binary Builds · Production Control Plane
          </p>
          <h1 className="mt-1 font-display text-3xl font-normal tracking-[-0.02em] text-[var(--ink)]">
            ResumeCraft AI Admin Panel
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            All metrics below are real runtime counters (zero mocked stats). Changes take effect immediately without modifying source code.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void loadOverview()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              clearAdminSessionToken();
              setData(null);
              void loadOverview();
            }}
          >
            <Lock className="h-3.5 w-3.5" />
            Lock Session
          </Button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[var(--ink)] text-[var(--bg)]'
                  : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & REAL TELEMETRY */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Observed Signed-In Users',
                value: String(data.metrics.observedUsersCount),
                sub: `${data.metrics.activeUsersTodayCount} active today`,
              },
              {
                label: 'AI Requests (Today / Total)',
                value: `${data.metrics.aiRequestsToday} / ${data.metrics.aiRequestsTotal}`,
                sub: `${data.metrics.aiCacheHits} cache hits · ${data.metrics.aiFallbacksTriggered} failovers`,
              },
              {
                label: 'Resumes & Exports',
                value: `${data.metrics.resumeCreates} / ${totalExports}`,
                sub: `PDF ${data.metrics.resumeExports.pdf || 0} · DOCX ${data.metrics.resumeExports.docx || 0} · TXT ${data.metrics.resumeExports.txt || 0}`,
              },
              {
                label: 'Operating Budget Mode',
                value: data.metrics.actualMonthlyBudgetMode,
                sub: `Ref. API value ~$${data.metrics.referenceEstimatedUsd} (Estimated)`,
              },
            ].map((card) => (
              <Card key={card.label} className="p-5">
                <div className="text-xs text-[var(--muted)]">{card.label}</div>
                <div className="mt-1.5 font-mono text-2xl font-semibold text-[var(--ink)]">
                  {card.value}
                </div>
                <div className="mt-1 text-[11px] text-[var(--muted)]">{card.sub}</div>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="font-display text-lg text-[var(--ink)]">Infrastructure & Storage Status</h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2 border-b border-[var(--line)] pb-1.5">
                  <dt className="text-[var(--muted)]">Active Runtime</dt>
                  <dd className="font-mono text-[var(--ink)]">{data.metrics.infrastructureStatus.runtime}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-[var(--line)] pb-1.5">
                  <dt className="text-[var(--muted)]">Active Database</dt>
                  <dd className="font-mono text-[var(--ink)]">{data.metrics.infrastructureStatus.databaseActive}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-[var(--line)] pb-1.5">
                  <dt className="text-[var(--muted)]">Supabase Env Configured</dt>
                  <dd className="font-mono text-[var(--ink)]">
                    {data.metrics.infrastructureStatus.supabaseConfigured ? 'Yes' : 'Not yet (migrations ready)'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-[var(--line)] pb-1.5">
                  <dt className="text-[var(--muted)]">Razorpay Server Keys</dt>
                  <dd className="font-mono text-[var(--ink)]">
                    {data.metrics.infrastructureStatus.razorpayConfigured ? 'Configured' : 'Sandbox (unconfigured)'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-[var(--line)] pb-1.5">
                  <dt className="text-[var(--muted)]">Cloudflare Turnstile</dt>
                  <dd className="font-mono text-[var(--ink)]">
                    {data.metrics.infrastructureStatus.turnstileConfigured ? 'Active' : 'Not configured'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--muted)]">Server Uptime / API Calls</dt>
                  <dd className="font-mono text-[var(--ink)]">
                    {data.metrics.uptimeSec}s · {data.metrics.totalApiRequests} reqs
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] text-[var(--muted)]">
                {data.metrics.infrastructureStatus.databaseUsageNote}
              </p>
            </Card>

            <Card className="p-5">
              <h2 className="font-display text-lg text-[var(--ink)]">Token Telemetry (Estimated)</h2>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Character-based token estimates from live AI gateway calls. Free-tier providers keep actual spend at ₹0.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
                  <div className="text-[var(--muted)]">Est. Input Tokens</div>
                  <div className="mt-1 font-mono text-lg text-[var(--ink)]">
                    {data.metrics.estimatedTokensIn.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
                  <div className="text-[var(--muted)]">Est. Output Tokens</div>
                  <div className="mt-1 font-mono text-lg text-[var(--ink)]">
                    {data.metrics.estimatedTokensOut.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
                  <div className="text-[var(--muted)]">AI Errors (Runtime)</div>
                  <div className="mt-1 font-mono text-lg text-[var(--ink)]">
                    {data.metrics.aiErrorsTotal}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
                  <div className="text-[var(--muted)]">Global Daily Cap</div>
                  <div className="mt-1 font-mono text-lg text-[var(--ink)]">
                    {data.metrics.aiRequestsToday} / {data.quotas.globalDailyCap}
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-PROVIDER AI & QUOTA CONTROLS */}
      {tab === 'ai' && quotasForm && (
        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg text-[var(--ink)]">Multi-Provider AI Gateway</h2>
                <p className="text-xs text-[var(--muted)]">
                  API keys are managed strictly via server environment secrets (never entered in browser UI). Adjust provider priority, enabled status, models, and circuit breakers below.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {data.providers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 font-semibold text-[var(--ink)]">
                        <span>{p.label}</span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] ${
                            p.configured
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                              : 'bg-[var(--neutral-soft)] text-[var(--muted)]'
                          }`}
                        >
                          {p.configured ? `${p.envKeyName} configured` : `${p.envKeyName} missing`}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] ${
                            p.health?.circuitState === 'open'
                              ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                              : 'bg-[var(--surface)] text-[var(--muted)]'
                          }`}
                        >
                          circuit: {p.health?.circuitState || 'closed'}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[var(--muted)]">
                        Priority #{p.priority} · Primary: <code className="font-mono">{p.primaryModel}</code> · Light:{' '}
                        <code className="font-mono">{p.lightModel}</code> · Calls: {p.health?.totalCalls || 0} (Failures:{' '}
                        {p.health?.totalFailures || 0}, Last latency: {p.health?.lastLatencyMs || 0}ms)
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--muted)]">{p.freeTierNote}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant={p.enabled ? 'secondary' : 'accent'}
                        disabled={savingKey === `prov-${p.id}`}
                        onClick={() =>
                          void patchAdmin(
                            `prov-${p.id}`,
                            '/providers',
                            { id: p.id, enabled: !p.enabled },
                            `${p.label} ${p.enabled ? 'disabled' : 'enabled'}`
                          )
                        }
                      >
                        {p.enabled ? 'Disable' : 'Enable'}
                      </Button>
                      {p.health && (p.health.circuitState !== 'closed' || p.health.totalFailures > 0) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            void patchAdmin(
                              `reset-${p.id}`,
                              '/providers',
                              { id: p.id, resetCircuitBreaker: true },
                              `Reset circuit breaker for ${p.id}`
                            )
                          }
                        >
                          Reset Circuit
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-lg text-[var(--ink)]">Quotas & ₹0 Budget Hard Caps</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  ['guestDailyLimit', 'Guest Daily Limit'],
                  ['freeDailyLimit', 'Free Daily Limit'],
                  ['freeMonthlyLimit', 'Free Monthly Limit'],
                  ['proDailyLimit', 'Pro Daily Limit'],
                  ['proMonthlyLimit', 'Pro Monthly Limit'],
                  ['globalDailyCap', 'Global Daily Cap (Hard Stop)'],
                  ['maxConcurrentAi', 'Max Concurrent AI Calls'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="mb-1 block text-xs text-[var(--muted)]">{label}</label>
                  <Input
                    type="number"
                    value={quotasForm[field]}
                    onChange={(e) =>
                      setQuotasForm({ ...quotasForm, [field]: Number(e.target.value) || 0 })
                    }
                  />
                </div>
              ))}
            </div>
            <Button
              className="mt-4"
              size="sm"
              disabled={savingKey === 'quotas'}
              onClick={() => void patchAdmin('quotas', '/quotas', quotasForm, 'AI quotas updated')}
            >
              Save Quota Settings
            </Button>
          </Card>
        </div>
      )}

      {/* TAB 3: USERS & ATOMIC CREDIT WALLET MANAGEMENT */}
      {tab === 'users' && (
        <Card className="p-5">
          <h2 className="font-display text-lg text-[var(--ink)]">Observed Users & Credit Wallets</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Users appear here automatically as they authenticate with the API. Manage plans, ad-free status, suspension, or issue atomic AI credits.
          </p>
          {data.users.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-[var(--line)] p-6 text-center text-xs text-[var(--muted)]">
              No signed-in user API sessions recorded yet since server startup.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {data.users.map((u) => (
                <div
                  key={u.uid}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs"
                >
                  <div>
                    <div className="font-semibold text-[var(--ink)]">{u.email || u.uid}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--muted)]">
                      Plan: {u.plan.toUpperCase()} · Status: {u.status} · Ad-Free: {u.adFree ? 'Yes' : 'No'} · AI Today: {u.aiUsedToday} · Credits: {u.creditsBalance}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void patchAdmin(
                          `plan-${u.uid}`,
                          '/users',
                          { uid: u.uid, plan: u.plan === 'pro' ? 'free' : 'pro', adFree: u.plan !== 'pro' },
                          `Updated plan for ${u.email || u.uid}`
                        )
                      }
                    >
                      Switch to {u.plan === 'pro' ? 'Free' : 'Pro'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void patchAdmin(
                          `status-${u.uid}`,
                          '/users',
                          { uid: u.uid, status: u.status === 'active' ? 'suspended' : 'active' },
                          `Updated account status`
                        )
                      }
                    >
                      {u.status === 'active' ? 'Suspend' : 'Activate'}
                    </Button>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        placeholder="+50"
                        className="h-8 w-20 font-mono text-xs"
                        value={creditAdjustMap[u.uid] || ''}
                        onChange={(e) =>
                          setCreditAdjustMap({ ...creditAdjustMap, [u.uid]: e.target.value })
                        }
                      />
                      <Button
                        size="sm"
                        onClick={() => {
                          const delta = Number(creditAdjustMap[u.uid] || '0');
                          if (!delta) return;
                          void patchAdmin(
                            `cred-${u.uid}`,
                            '/users',
                            { uid: u.uid, creditsDelta: delta, reason: 'Admin panel credit adjustment' },
                            `Adjusted credits by ${delta > 0 ? `+${delta}` : delta}`
                          );
                          setCreditAdjustMap({ ...creditAdjustMap, [u.uid]: '' });
                        }}
                      >
                        Apply Credits
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* TAB 4: TEMPLATES (50 FREE/PRO TOGGLES), PRICING & PAYMENTS */}
      {tab === 'monetization' && <AdminMonetizationTab data={data} patchAdmin={patchAdmin} />}

      {/* TAB 5: FEATURE FLAGS, ADSENSE & MAINTENANCE MODE */}
      {tab === 'flags' && flagsForm && maintForm && (
        <AdminFlagsTab
          flagsForm={flagsForm}
          setFlagsForm={setFlagsForm}
          maintForm={maintForm}
          setMaintForm={setMaintForm}
          savingKey={savingKey}
          patchAdmin={patchAdmin}
        />
      )}

      {/* TAB 6: APP VERSIONS (WEB + ANDROID), ERROR/AUDIT LOGS & SUPPORT TICKETS */}
      {tab === 'ops' && versionsForm && (
        <AdminOpsTab
          data={data}
          versionsForm={versionsForm}
          setVersionsForm={setVersionsForm}
          savingKey={savingKey}
          patchAdmin={patchAdmin}
        />
      )}
    </div>
  );
};
