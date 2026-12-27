import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LayoutGrid,
  MessageSquare,
  Smartphone,
} from 'lucide-react';
import { Button, Card, Input } from '../../components/ui/Primitives';
import { TEMPLATE_DEFINITIONS } from '../templates/templateConfig';
import {
  formatPriceDisplay,
  normalizeCurrencyCode,
} from '../../shared/pricingCurrencies';

export interface AdminOverviewData {
  generatedAt: number;
  metrics: {
    uptimeSec: number;
    totalApiRequests: number;
    aiRequestsTotal: number;
    aiRequestsToday: number;
    aiCacheHits: number;
    aiFallbacksTriggered: number;
    aiErrorsTotal: number;
    resumeCreates: number;
    resumeExports: Record<string, number>;
    observedUsersCount: number;
    activeUsersTodayCount: number;
    estimatedTokensIn: number;
    estimatedTokensOut: number;
    referenceEstimatedUsd: number;
    isCostEstimated: boolean;
    actualMonthlyBudgetMode: string;
    infrastructureStatus: {
      runtime: string;
      databaseActive: string;
      supabaseConfigured: boolean;
      razorpayConfigured: boolean;
      turnstileConfigured: boolean;
      databaseUsageNote: string;
    };
  };
  providers: Array<{
    id: 'gemini' | 'groq' | 'openrouter' | 'cloudflare_ai';
    label: string;
    enabled: boolean;
    priority: number;
    primaryModel: string;
    lightModel: string;
    supportsVision: boolean;
    timeoutMs: number;
    commercialNote: string;
    freeTierNote: string;
    envKeyName: string;
    configured: boolean;
    health: {
      circuitState: 'closed' | 'open' | 'half_open';
      consecutiveFailures: number;
      totalCalls: number;
      totalFailures: number;
      lastError: string | null;
      lastLatencyMs: number;
      estimatedInputTokens: number;
      estimatedOutputTokens: number;
    } | null;
  }>;
  quotas: {
    guestDailyLimit: number;
    freeDailyLimit: number;
    freeMonthlyLimit: number;
    proDailyLimit: number;
    proMonthlyLimit: number;
    globalDailyCap: number;
    maxConcurrentAi: number;
  };
  featureFlags: {
    aiEnabled: boolean;
    multimodalImportEnabled: boolean;
    voiceInputEnabled: boolean;
    ocrEnabled: boolean;
    portfolioSitesEnabled: boolean;
    paymentsTestModeEnabled: boolean;
    livePaymentsEnabled: boolean;
    googlePlayBillingEnabled: boolean;
    adsEnabled: boolean;
    adsensePublisherId: string;
    adsenseSlotDashboard: string;
    adsenseSlotTemplates: string;
    turnstileRequired: boolean;
  };
  maintenance: {
    enabled: boolean;
    message: string;
    allowManualEditing: boolean;
  };
  templateTiers: Record<string, 'free' | 'pro'>;
  pricingPacks: Array<{
    id: string;
    name: string;
    type: 'subscription' | 'credits';
    priceInr: number;
    creditsGranted: number;
    durationDays: number;
    active: boolean;
    description: string;
  }>;
  appVersions: {
    webVersion: string;
    androidMinVersionCode: number;
    androidLatestVersionCode: number;
    androidMinVersionName: string;
    androidLatestVersionName: string;
    forceUpdateMessage: string;
    releaseNotes: string;
  };
  users: Array<{
    uid: string;
    email: string;
    plan: 'free' | 'pro';
    adFree: boolean;
    status: 'active' | 'suspended';
    aiUsedToday: number;
    aiUsedMonth: number;
    creditsBalance: number;
    lastSeenAt: number;
  }>;
  payments: Array<{
    id: string;
    orderId: string;
    provider: string;
    email: string;
    packId: string;
    amountInr: number;
    amountDisplay?: number;
    currency?: string;
    status: string;
    createdAt: number;
  }>;
  errorLogs: Array<{ id: string; source: string; code: string; message: string; createdAt: number }>;
  auditLogs: Array<{
    id: string;
    actorEmail: string;
    action: string;
    target: string;
    details: string;
    createdAt: number;
  }>;
  feedbackUnavailable?: boolean;
  feedbackTickets: Array<{
    id: string;
    email: string;
    category: string;
    subject: string;
    message: string;
    status: 'open' | 'in_progress' | 'resolved';
    adminNote: string;
    createdAt: number;
  }>;
}

type PatchAdminFn = (key: string, path: string, body: unknown, toastTitle: string) => Promise<void>;

export const AdminMonetizationTab: React.FC<{
  data: AdminOverviewData;
  patchAdmin: PatchAdminFn;
}> = ({ data, patchAdmin }) => (
  <div className="space-y-6">
    <Card className="p-5">
      <div className="flex items-center gap-2">
        <LayoutGrid className="h-4 w-4 text-[var(--accent)]" />
        <h2 className="font-display text-lg text-[var(--ink)]">
          Template Tier Controls ({Object.keys(TEMPLATE_DEFINITIONS).length} Templates)
        </h2>
      </div>
      <p className="mt-1 text-xs text-[var(--muted)]">
        Toggle any template between Free and Pro dynamically. All{' '}
        {Object.keys(TEMPLATE_DEFINITIONS).length} templates default to Free during launch.
      </p>
      <div className="mt-4 grid max-h-72 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4">
        {Object.values(TEMPLATE_DEFINITIONS).map((tpl) => {
          const tier = data.templateTiers[tpl.id] || 'free';
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() =>
                void patchAdmin(
                  `tpl-${tpl.id}`,
                  '/templates',
                  { templateId: tpl.id, tier: tier === 'free' ? 'pro' : 'free' },
                  `${tpl.name} set to ${tier === 'free' ? 'Pro' : 'Free'}`
                )
              }
              className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-left text-xs hover:border-[var(--line-strong)]"
            >
              <span className="truncate font-medium text-[var(--ink)]">{tpl.name}</span>
              <span
                className={`ml-2 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                  tier === 'pro'
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--surface)] text-[var(--muted)]'
                }`}
              >
                {tier}
              </span>
            </button>
          );
        })}
      </div>
    </Card>

    <Card className="p-5">
      <h2 className="font-display text-lg text-[var(--ink)]">Pricing Packs &amp; Subscriptions</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {data.pricingPacks.map((pack) => (
          <div
            key={pack.id}
            className="flex items-center justify-between rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 text-xs"
          >
            <div>
              <div className="font-semibold text-[var(--ink)]">{pack.name}</div>
              <div className="mt-0.5 font-mono text-[var(--muted)]">
                ₹{pack.priceInr} · +{pack.creditsGranted} credits · {pack.type}
              </div>
            </div>
            <Button
              size="sm"
              variant={pack.active ? 'secondary' : 'accent'}
              onClick={() =>
                void patchAdmin(
                  `pack-${pack.id}`,
                  '/pricing',
                  {
                    id: pack.id,
                    priceInr: pack.priceInr,
                    creditsGranted: pack.creditsGranted,
                    active: !pack.active,
                  },
                  `${pack.name} ${pack.active ? 'hidden' : 'activated'}`
                )
              }
            >
              {pack.active ? 'Active' : 'Disabled'}
            </Button>
          </div>
        ))}
      </div>
    </Card>

    <Card className="p-5">
      <h2 className="font-display text-lg text-[var(--ink)]">Payment Ledger</h2>
      {data.payments.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--muted)]">
          No Razorpay or Play Billing transactions recorded yet.
        </p>
      ) : (
        <div className="mt-3 space-y-2 text-xs">
          {data.payments.map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono"
            >
              <span>{p.orderId}</span>
              <span>{p.email}</span>
              <span>
                {p.currency && p.amountDisplay !== undefined && normalizeCurrencyCode(p.currency)
                  ? `${formatPriceDisplay(p.amountDisplay, normalizeCurrencyCode(p.currency)!)} (${p.currency})`
                  : `₹${p.amountInr}`}{' '}
                ({p.packId})
              </span>
              <span className="uppercase">{p.status}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  </div>
);

export const AdminFlagsTab: React.FC<{
  flagsForm: AdminOverviewData['featureFlags'];
  setFlagsForm: React.Dispatch<React.SetStateAction<AdminOverviewData['featureFlags'] | null>>;
  maintForm: AdminOverviewData['maintenance'];
  setMaintForm: React.Dispatch<React.SetStateAction<AdminOverviewData['maintenance'] | null>>;
  savingKey: string | null;
  patchAdmin: PatchAdminFn;
}> = ({ flagsForm, setFlagsForm, maintForm, setMaintForm, savingKey, patchAdmin }) => (
  <div className="space-y-6">
    <Card className="p-5">
      <h2 className="font-display text-lg text-[var(--ink)]">Feature Flags &amp; Safety Locks</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {(
          [
            ['aiEnabled', 'Enable Server AI Gateway'],
            ['multimodalImportEnabled', 'Multimodal Import (PDF/DOCX/OCR/Voice)'],
            ['voiceInputEnabled', 'Voice Resume Dictation'],
            ['ocrEnabled', 'Image / Scan OCR'],
            ['portfolioSitesEnabled', 'Shareable Portfolio Sites'],
            ['paymentsTestModeEnabled', 'Razorpay Test Mode Checkout'],
            ['livePaymentsEnabled', 'Live Payments (Keep OFF during ₹0 launch)'],
            ['googlePlayBillingEnabled', 'Android Google Play Billing'],
            ['adsEnabled', 'Enable Google AdSense (Keep OFF until approved)'],
            ['turnstileRequired', 'Require Turnstile on Guest AI'],
          ] as const
        ).map(([key, label]) => (
          <label
            key={key}
            className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-3 text-xs"
          >
            <span className="font-medium text-[var(--ink)]">{label}</span>
            <input
              type="checkbox"
              checked={flagsForm[key]}
              onChange={(e) => setFlagsForm({ ...flagsForm, [key]: e.target.checked })}
            />
          </label>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">
            AdSense Publisher ID (ca-pub-...)
          </label>
          <Input
            placeholder="ca-pub-xxxxxxxxxxxxxxxx"
            value={flagsForm.adsensePublisherId}
            onChange={(e) => setFlagsForm({ ...flagsForm, adsensePublisherId: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">Dashboard Ad Slot ID</label>
          <Input
            placeholder="Optional"
            value={flagsForm.adsenseSlotDashboard}
            onChange={(e) => setFlagsForm({ ...flagsForm, adsenseSlotDashboard: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">Templates Ad Slot ID</label>
          <Input
            placeholder="Optional"
            value={flagsForm.adsenseSlotTemplates}
            onChange={(e) => setFlagsForm({ ...flagsForm, adsenseSlotTemplates: e.target.value })}
          />
        </div>
      </div>

      <Button
        className="mt-4"
        size="sm"
        disabled={savingKey === 'flags'}
        onClick={() =>
          void patchAdmin('flags', '/feature-flags', flagsForm, 'Feature flags & ad controls saved')
        }
      >
        Save Feature Flags &amp; Ad Controls
      </Button>
    </Card>

    <Card className="p-5">
      <div className="flex items-center gap-2 text-[var(--ink)]">
        <AlertTriangle className="h-4 w-4 text-[var(--accent)]" />
        <h2 className="font-display text-lg">Maintenance Mode</h2>
      </div>
      <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--ink)]">
        <input
          type="checkbox"
          checked={maintForm.enabled}
          onChange={(e) => setMaintForm({ ...maintForm, enabled: e.target.checked })}
        />
        <span>Display maintenance banner across Web &amp; Android clients</span>
      </label>
      <div className="mt-3">
        <label className="mb-1 block text-xs text-[var(--muted)]">Banner message</label>
        <Input
          value={maintForm.message}
          onChange={(e) => setMaintForm({ ...maintForm, message: e.target.value })}
        />
      </div>
      <Button
        className="mt-4"
        size="sm"
        disabled={savingKey === 'maint'}
        onClick={() =>
          void patchAdmin('maint', '/maintenance', maintForm, 'Maintenance settings saved')
        }
      >
        Save Maintenance Settings
      </Button>
    </Card>
  </div>
);

export const AdminOpsTab: React.FC<{
  data: AdminOverviewData;
  versionsForm: AdminOverviewData['appVersions'];
  setVersionsForm: React.Dispatch<React.SetStateAction<AdminOverviewData['appVersions'] | null>>;
  savingKey: string | null;
  patchAdmin: PatchAdminFn;
}> = ({ data, versionsForm, setVersionsForm, savingKey, patchAdmin }) => (
  <div className="space-y-6">
    <Card className="p-5">
      <div className="flex items-center gap-2">
        <Smartphone className="h-4 w-4 text-[var(--accent)]" />
        <h2 className="font-display text-lg text-[var(--ink)]">
          Web &amp; Native Android Version Control
        </h2>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">Web Version</label>
          <Input
            value={versionsForm.webVersion}
            onChange={(e) => setVersionsForm({ ...versionsForm, webVersion: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">Android Min Version Code</label>
          <Input
            type="number"
            value={versionsForm.androidMinVersionCode}
            onChange={(e) =>
              setVersionsForm({
                ...versionsForm,
                androidMinVersionCode: Number(e.target.value) || 1,
              })
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">
            Android Latest Version Code
          </label>
          <Input
            type="number"
            value={versionsForm.androidLatestVersionCode}
            onChange={(e) =>
              setVersionsForm({
                ...versionsForm,
                androidLatestVersionCode: Number(e.target.value) || 1,
              })
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">Android Min Version Name</label>
          <Input
            value={versionsForm.androidMinVersionName}
            onChange={(e) =>
              setVersionsForm({ ...versionsForm, androidMinVersionName: e.target.value })
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">
            Android Latest Version Name
          </label>
          <Input
            value={versionsForm.androidLatestVersionName}
            onChange={(e) =>
              setVersionsForm({ ...versionsForm, androidLatestVersionName: e.target.value })
            }
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-[var(--muted)]">Force-Update Message</label>
          <Input
            value={versionsForm.forceUpdateMessage}
            onChange={(e) =>
              setVersionsForm({ ...versionsForm, forceUpdateMessage: e.target.value })
            }
          />
        </div>
      </div>
      <Button
        className="mt-4"
        size="sm"
        disabled={savingKey === 'versions'}
        onClick={() =>
          void patchAdmin('versions', '/app-versions', versionsForm, 'App version metadata saved')
        }
      >
        Save Version Config
      </Button>
    </Card>

    <Card className="p-5">
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-[var(--accent)]" />
        <h2 className="font-display text-lg text-[var(--ink)]">
          User Feedback &amp; Support Tickets ({data.feedbackTickets.length})
        </h2>
      </div>
      {data.feedbackUnavailable ? (
        <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Support storage is unavailable. Check the database connection.</p>
      ) : data.feedbackTickets.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--muted)]">No user feedback tickets submitted yet.</p>
      ) : (
        <div className="mt-3 space-y-2.5 text-xs">
          {data.feedbackTickets.map((t) => (
            <div key={t.id} className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[var(--ink)]">{t.subject}</span>
                  <span className="ml-2 font-mono text-[10px] text-[var(--muted)] uppercase">
                    [{t.category}] · {t.email} · {t.id}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {(['open', 'in_progress', 'resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        void patchAdmin(
                          `tkt-${t.id}`,
                          '/feedback',
                          { id: t.id, status: st, adminNote: t.adminNote },
                          `Ticket marked ${st}`
                        )
                      }
                      className={`cursor-pointer rounded-md px-2 py-1 font-mono text-[10px] ${
                        t.status === st
                          ? 'bg-[var(--ink)] text-[var(--bg)]'
                          : 'border border-[var(--line)] text-[var(--muted)]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1.5 text-[var(--muted)]">{t.message}</p>
            </div>
          ))}
        </div>
      )}
    </Card>

    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5">
        <h2 className="font-display text-lg text-[var(--ink)]">
          Error Monitoring ({data.errorLogs.length})
        </h2>
        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto text-xs">
          {data.errorLogs.length === 0 ? (
            <div className="flex items-center gap-2 text-[var(--muted)]">
              <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />
              <span>Zero server/AI errors recorded in current runtime.</span>
            </div>
          ) : (
            data.errorLogs.map((e) => (
              <div key={e.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5">
                <div className="flex justify-between font-mono text-[10px] text-[var(--danger)]">
                  <span>
                    {e.source} · {e.code}
                  </span>
                  <span>{new Date(e.createdAt).toLocaleTimeString()}</span>
                </div>
                <div className="mt-1 text-[var(--ink)]">{e.message}</div>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="font-display text-lg text-[var(--ink)]">
          Security &amp; Admin Audit Log ({data.auditLogs.length})
        </h2>
        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto text-xs">
          {data.auditLogs.length === 0 ? (
            <p className="text-[var(--muted)]">Audit entries appear automatically on admin actions.</p>
          ) : (
            data.auditLogs.map((a) => (
              <div key={a.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5">
                <div className="flex justify-between font-mono text-[10px] text-[var(--accent-ink)]">
                  <span>
                    {a.action} · {a.target}
                  </span>
                  <span>{new Date(a.createdAt).toLocaleTimeString()}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--muted)]">
                  {a.actorEmail}: {a.details}
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  </div>
);
