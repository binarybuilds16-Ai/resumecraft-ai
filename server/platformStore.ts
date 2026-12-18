import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildAllCurrencyPrices,
  type SupportedCurrencyCode,
} from '../src/shared/pricingCurrencies.ts';

export type AiProviderId = 'gemini' | 'groq' | 'openrouter' | 'cloudflare_ai';

export interface AiProviderConfig {
  id: AiProviderId;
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
}

export interface ProviderRuntimeHealth {
  circuitState: 'closed' | 'open' | 'half_open';
  consecutiveFailures: number;
  openedAt: number | null;
  totalCalls: number;
  totalFailures: number;
  lastError: string | null;
  lastLatencyMs: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
}

export interface QuotaSettings {
  guestDailyLimit: number;
  freeDailyLimit: number;
  freeMonthlyLimit: number;
  proDailyLimit: number;
  proMonthlyLimit: number;
  globalDailyCap: number;
  maxConcurrentAi: number;
}

export interface FeatureFlags {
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
}

export interface MaintenanceConfig {
  enabled: boolean;
  message: string;
  allowManualEditing: boolean;
}

export interface PricingPack {
  id: string;
  name: string;
  type: 'subscription' | 'credits';
  priceInr: number;
  creditsGranted: number;
  durationDays: number;
  active: boolean;
  description: string;
}

export interface AppVersionConfig {
  webVersion: string;
  androidMinVersionCode: number;
  androidLatestVersionCode: number;
  androidMinVersionName: string;
  androidLatestVersionName: string;
  forceUpdateMessage: string;
  releaseNotes: string;
}

export interface CreditLedgerEntry {
  id: string;
  uid: string;
  delta: number;
  balanceAfter: number;
  reason: string;
  idempotencyKey: string;
  actor: string;
  createdAt: number;
}

export interface UserWalletState {
  uid: string;
  balance: number;
  lifetimePurchased: number;
  lifetimeSpent: number;
  ledger: CreditLedgerEntry[];
}

export interface TrackedUserRecord {
  uid: string;
  email: string;
  plan: 'free' | 'pro';
  adFree: boolean;
  status: 'active' | 'suspended';
  aiUsedToday: number;
  aiUsedMonth: number;
  lastDayKey: string;
  lastMonthKey: string;
  firstSeenAt: number;
  lastSeenAt: number;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  paymentId?: string;
  provider: 'razorpay_test' | 'razorpay_live' | 'google_play';
  uid: string;
  email: string;
  packId: string;
  amountInr: number;
  amountMinor?: number;
  amountDisplay?: number;
  currency: string;
  status: 'created' | 'verified' | 'failed' | 'refunded';
  createdAt: number;
  updatedAt: number;
}

export interface ErrorLogEntry {
  id: string;
  source: 'server' | 'ai_gateway' | 'billing' | 'client';
  code: string;
  message: string;
  createdAt: number;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  ipHash: string;
  createdAt: number;
}

export interface FeedbackTicket {
  id: string;
  uid: string;
  email: string;
  category: 'bug' | 'feature' | 'billing' | 'general';
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved';
  adminNote: string;
  createdAt: number;
  updatedAt: number;
}

export interface PlatformPersistedConfig {
  providers: AiProviderConfig[];
  quotas: QuotaSettings;
  featureFlags: FeatureFlags;
  maintenance: MaintenanceConfig;
  templateTiers: Record<string, 'free' | 'pro'>;
  pricingPacks: PricingPack[];
  appVersions: AppVersionConfig;
}

const DEFAULT_CONFIG: PlatformPersistedConfig = {
  providers: [
    {
      id: 'gemini',
      label: 'Google Gemini (Primary)',
      enabled: true,
      priority: 1,
      primaryModel: 'gemini-4-hydrogen',
      lightModel: 'gemini-3.5-flash-lite',
      supportsVision: true,
      timeoutMs: 25_000,
      commercialNote: 'Primary provider with structured JSON schema & multimodal OCR.',
      freeTierNote: 'Google AI Studio free tier; subject to Google RPM/RPD caps.',
      envKeyName: 'GEMINI_API_KEY',
    },
    {
      id: 'groq',
      label: 'Groq Cloud (Fast Text Fallback)',
      enabled: true,
      priority: 2,
      primaryModel: 'llama-3.3-70b-versatile',
      lightModel: 'llama-3.1-8b-instant',
      supportsVision: false,
      timeoutMs: 18_000,
      commercialNote: 'Approved fallback for text actions; verify Groq commercial free-tier quota.',
      freeTierNote: 'Free tier has strict tokens/min and requests/day caps.',
      envKeyName: 'GROQ_API_KEY',
    },
    {
      id: 'openrouter',
      label: 'OpenRouter (Model Router Fallback)',
      enabled: true,
      priority: 3,
      primaryModel: 'meta-llama/llama-3.3-70b-instruct:free',
      lightModel: 'meta-llama/llama-3.2-3b-instruct:free',
      supportsVision: false,
      timeoutMs: 22_000,
      commercialNote: 'Only enable models with privacy/data-retention terms compatible with user resumes.',
      freeTierNote: 'Free `:free` models are rate-limited (e.g., 50 req/day on free accounts).',
      envKeyName: 'OPENROUTER_API_KEY',
    },
    {
      id: 'cloudflare_ai',
      label: 'Cloudflare Workers AI (Edge Fallback)',
      enabled: true,
      priority: 4,
      primaryModel: '@cf/meta/llama-3.1-8b-instruct-fast',
      lightModel: '@cf/meta/llama-3.1-8b-instruct-fast',
      supportsVision: false,
      timeoutMs: 18_000,
      commercialNote: 'Zero-egress fallback when deployed on Cloudflare Workers.',
      freeTierNote: '10,000 Neurons/day included on Cloudflare Workers Free tier.',
      envKeyName: 'CLOUDFLARE_AI_API_TOKEN',
    },
  ],
  quotas: {
    guestDailyLimit: Number(process.env.AI_DAILY_QUOTA_GUEST || '3') || 3,
    freeDailyLimit: Number(process.env.AI_DAILY_QUOTA_FREE || '20') || 20,
    freeMonthlyLimit: 250,
    proDailyLimit: 100,
    proMonthlyLimit: 1500,
    globalDailyCap: Number(process.env.AI_GLOBAL_DAILY_CAP || '1500') || 1500,
    maxConcurrentAi: Number(process.env.AI_MAX_CONCURRENT || '25') || 25,
  },
  featureFlags: {
    aiEnabled: true,
    multimodalImportEnabled: true,
    voiceInputEnabled: true,
    ocrEnabled: true,
    portfolioSitesEnabled: true,
    paymentsTestModeEnabled: true,
    livePaymentsEnabled: false,
    googlePlayBillingEnabled: false,
    adsEnabled: false,
    adsensePublisherId: '',
    adsenseSlotDashboard: '',
    adsenseSlotTemplates: '',
    turnstileRequired: Boolean(process.env.TURNSTILE_SECRET_KEY),
  },
  maintenance: {
    enabled: false,
    message: 'Scheduled maintenance is underway. Manual resume editing and local exports remain available.',
    allowManualEditing: true,
  },
  templateTiers: {},
  pricingPacks: [
    {
      id: 'pro_monthly',
      name: 'Pro Monthly',
      type: 'subscription',
      priceInr: 499,
      creditsGranted: 100,
      durationDays: 30,
      active: true,
      description:
        'Watermark-free PDF & editable DOCX, all 14 exclusive Pro layouts, batch JD bullet tailoring, matched PDF cover letters & referral kit, Salary Negotiation Playbook, 100 daily AI actions & ad-free workspace.',
    },
  ],
  appVersions: {
    webVersion: '2.0.0',
    androidMinVersionCode: 1,
    androidLatestVersionCode: 1,
    androidMinVersionName: '1.0.0',
    androidLatestVersionName: '1.0.0',
    forceUpdateMessage: 'A newer version of ResumeCraft AI is available with important improvements.',
    releaseNotes: 'Initial production release with 50 templates, multimodal builder, and cloud sync.',
  },
};

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

class PlatformStore {
  public config: PlatformPersistedConfig = structuredClone(DEFAULT_CONFIG);
  public providerHealth = new Map<AiProviderId, ProviderRuntimeHealth>();
  public users = new Map<string, TrackedUserRecord>();
  public wallets = new Map<string, UserWalletState>();
  public payments = new Map<string, PaymentRecord>();
  public errorLogs: ErrorLogEntry[] = [];
  public auditLogs: AuditLogEntry[] = [];
  public feedbackTickets: FeedbackTicket[] = [];

  // Real runtime counters (zero mocked data)
  public telemetry = {
    serverStartedAt: Date.now(),
    totalApiRequests: 0,
    aiRequestsTotal: 0,
    aiRequestsToday: 0,
    aiDayKey: getTodayKey(),
    aiCacheHits: 0,
    aiFallbacksTriggered: 0,
    aiErrorsTotal: 0,
    resumeCreates: 0,
    resumeExports: {
      pdf: 0,
      docx: 0,
      txt: 0,
      html: 0,
      json: 0,
    } as Record<string, number>,
    activeUserHashesToday: new Set<string>(),
  };

  private processedIdempotencyKeys = new Set<string>();
  private walletLocks = new Map<string, Promise<unknown>>();
  private configFilePath = path.resolve(process.cwd(), '.runtime-state', 'platform-config.json');
  private runtimeFilePath = path.resolve(process.cwd(), '.runtime-state', 'runtime-state.json');
  private runtimePersistTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    for (const p of this.config.providers) {
      this.providerHealth.set(p.id, {
        circuitState: 'closed',
        consecutiveFailures: 0,
        openedAt: null,
        totalCalls: 0,
        totalFailures: 0,
        lastError: null,
        lastLatencyMs: 0,
        estimatedInputTokens: 0,
        estimatedOutputTokens: 0,
      });
    }
    this.loadPersistedConfig();
    this.loadPersistedRuntimeState();
  }

  private loadPersistedConfig(): void {
    try {
      if (!fs.existsSync(this.configFilePath)) return;
      const raw = fs.readFileSync(this.configFilePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PlatformPersistedConfig>;
      if (parsed.quotas) this.config.quotas = { ...this.config.quotas, ...parsed.quotas };
      if (parsed.featureFlags) {
        this.config.featureFlags = { ...this.config.featureFlags, ...parsed.featureFlags };
      }
      if (parsed.maintenance) {
        this.config.maintenance = { ...this.config.maintenance, ...parsed.maintenance };
      }
      if (parsed.templateTiers) this.config.templateTiers = parsed.templateTiers;
      if (Array.isArray(parsed.pricingPacks) && parsed.pricingPacks.length > 0) {
        this.config.pricingPacks = parsed.pricingPacks;
      }
      if (parsed.appVersions) {
        this.config.appVersions = { ...this.config.appVersions, ...parsed.appVersions };
      }
      if (Array.isArray(parsed.providers) && parsed.providers.length > 0) {
        this.config.providers = parsed.providers;
      }
    } catch {
      // Ignore corrupt/absent local config and continue with safe defaults
    }
  }

  private loadPersistedRuntimeState(): void {
    try {
      if (!fs.existsSync(this.runtimeFilePath)) return;
      const raw = fs.readFileSync(this.runtimeFilePath, 'utf8');
      const parsed = JSON.parse(raw) as {
        users?: TrackedUserRecord[];
        wallets?: UserWalletState[];
        payments?: PaymentRecord[];
        feedbackTickets?: FeedbackTicket[];
        auditLogs?: AuditLogEntry[];
        errorLogs?: ErrorLogEntry[];
        telemetry?: {
          totalApiRequests?: number;
          aiRequestsTotal?: number;
          aiRequestsToday?: number;
          aiDayKey?: string;
          aiCacheHits?: number;
          aiFallbacksTriggered?: number;
          aiErrorsTotal?: number;
          resumeCreates?: number;
          resumeExports?: Record<string, number>;
        };
      };

      if (Array.isArray(parsed.users)) {
        for (const u of parsed.users) {
          if (u?.uid) this.users.set(u.uid, u);
        }
      }
      if (Array.isArray(parsed.wallets)) {
        for (const w of parsed.wallets) {
          if (w?.uid) {
            this.wallets.set(w.uid, w);
            if (Array.isArray(w.ledger)) {
              for (const entry of w.ledger) {
                if (entry?.idempotencyKey) {
                  this.processedIdempotencyKeys.add(`${w.uid}:${entry.idempotencyKey}`);
                }
              }
            }
          }
        }
      }
      if (Array.isArray(parsed.payments)) {
        for (const pay of parsed.payments) {
          if (pay?.orderId) this.payments.set(pay.orderId, pay);
        }
      }
      if (Array.isArray(parsed.feedbackTickets)) {
        this.feedbackTickets = parsed.feedbackTickets.slice(0, 300);
      }
      if (Array.isArray(parsed.auditLogs)) {
        this.auditLogs = parsed.auditLogs.slice(0, 500);
      }
      if (Array.isArray(parsed.errorLogs)) {
        this.errorLogs = parsed.errorLogs.slice(0, 200);
      }
      if (parsed.telemetry) {
        this.telemetry.totalApiRequests = parsed.telemetry.totalApiRequests || 0;
        this.telemetry.aiRequestsTotal = parsed.telemetry.aiRequestsTotal || 0;
        if (parsed.telemetry.aiDayKey === getTodayKey()) {
          this.telemetry.aiRequestsToday = parsed.telemetry.aiRequestsToday || 0;
        }
        this.telemetry.aiCacheHits = parsed.telemetry.aiCacheHits || 0;
        this.telemetry.aiFallbacksTriggered = parsed.telemetry.aiFallbacksTriggered || 0;
        this.telemetry.aiErrorsTotal = parsed.telemetry.aiErrorsTotal || 0;
        this.telemetry.resumeCreates = parsed.telemetry.resumeCreates || 0;
        if (parsed.telemetry.resumeExports) {
          this.telemetry.resumeExports = {
            ...this.telemetry.resumeExports,
            ...parsed.telemetry.resumeExports,
          };
        }
      }
    } catch {
      // Continue cleanly if local runtime snapshot is unreadable
    }
  }

  public persistConfig(): void {
    try {
      const dir = path.dirname(this.configFilePath);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.configFilePath, JSON.stringify(this.config, null, 2), 'utf8');
    } catch {
      // Read-only filesystems (e.g. serverless) silently keep in-memory state
    }
  }

  public schedulePersistRuntimeState(immediate = false): void {
    if (process.env.NODE_ENV === 'test' || process.env.AI_SIMULATE_LOAD_TEST === '1') {
      return;
    }
    if (immediate) {
      if (this.runtimePersistTimer) {
        clearTimeout(this.runtimePersistTimer);
        this.runtimePersistTimer = null;
      }
      this.flushRuntimeStateSync();
      return;
    }
    if (this.runtimePersistTimer) return;
    this.runtimePersistTimer = setTimeout(() => {
      this.runtimePersistTimer = null;
      this.flushRuntimeStateSync();
    }, 600);
  }

  private flushRuntimeStateSync(): void {
    try {
      const dir = path.dirname(this.runtimeFilePath);
      fs.mkdirSync(dir, { recursive: true });
      const snapshot = {
        savedAt: Date.now(),
        users: Array.from(this.users.values()).slice(-2000),
        wallets: Array.from(this.wallets.values()).slice(-2000),
        payments: Array.from(this.payments.values()).slice(-1000),
        feedbackTickets: this.feedbackTickets.slice(0, 300),
        auditLogs: this.auditLogs.slice(0, 500),
        errorLogs: this.errorLogs.slice(0, 200),
        telemetry: {
          totalApiRequests: this.telemetry.totalApiRequests,
          aiRequestsTotal: this.telemetry.aiRequestsTotal,
          aiRequestsToday: this.telemetry.aiRequestsToday,
          aiDayKey: this.telemetry.aiDayKey,
          aiCacheHits: this.telemetry.aiCacheHits,
          aiFallbacksTriggered: this.telemetry.aiFallbacksTriggered,
          aiErrorsTotal: this.telemetry.aiErrorsTotal,
          resumeCreates: this.telemetry.resumeCreates,
          resumeExports: this.telemetry.resumeExports,
        },
      };
      const tmpPath = `${this.runtimeFilePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(snapshot), 'utf8');
      fs.renameSync(tmpPath, this.runtimeFilePath);
    } catch {
      // Read-only filesystems silently stay in-memory
    }
  }

  /**
   * Optional non-blocking Supabase PostgREST sync when SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY
   * are configured. Never leaks errors or blocks request execution.
   */
  public syncSupabaseRow(table: string, row: Record<string, unknown>, onConflict?: string): void {
    const baseUrl = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!baseUrl || !serviceKey || process.env.NODE_ENV === 'test') return;
    const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
    void fetch(`${baseUrl}/rest/v1/${encodeURIComponent(table)}${qs}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify(row),
    }).catch(() => {
      // Non-blocking best-effort sync
    });
  }

  public isProviderConfigured(id: AiProviderId): boolean {
    if (process.env.AI_SIMULATE_LOAD_TEST === '1' && process.env.NODE_ENV !== 'production') {
      return true;
    }
    if (id === 'gemini') return Boolean(process.env.GEMINI_API_KEY?.trim());
    if (id === 'groq') return Boolean(process.env.GROQ_API_KEY?.trim());
    if (id === 'openrouter') return Boolean(process.env.OPENROUTER_API_KEY?.trim());
    if (id === 'cloudflare_ai') {
      return Boolean(
        process.env.CLOUDFLARE_AI_API_TOKEN?.trim() && process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
      );
    }
    return false;
  }

  public rollDailyTelemetryIfNeeded(): void {
    const today = getTodayKey();
    if (this.telemetry.aiDayKey !== today) {
      this.telemetry.aiDayKey = today;
      this.telemetry.aiRequestsToday = 0;
      this.telemetry.activeUserHashesToday.clear();
    }
  }

  public touchUser(uid: string, email: string): TrackedUserRecord {
    const now = Date.now();
    const today = getTodayKey();
    const month = getMonthKey();
    let rec = this.users.get(uid);
    if (!rec) {
      rec = {
        uid,
        email: email || '',
        plan: 'free',
        adFree: false,
        status: 'active',
        aiUsedToday: 0,
        aiUsedMonth: 0,
        lastDayKey: today,
        lastMonthKey: month,
        firstSeenAt: now,
        lastSeenAt: now,
      };
      this.users.set(uid, rec);
    } else {
      if (email && !rec.email) rec.email = email;
      rec.lastSeenAt = now;
      if (rec.lastDayKey !== today) {
        rec.lastDayKey = today;
        rec.aiUsedToday = 0;
      }
      if (rec.lastMonthKey !== month) {
        rec.lastMonthKey = month;
        rec.aiUsedMonth = 0;
      }
    }
    this.rollDailyTelemetryIfNeeded();
    this.telemetry.activeUserHashesToday.add(uid);
    this.schedulePersistRuntimeState();
    return rec;
  }

  public getWallet(uid: string): UserWalletState {
    let wallet = this.wallets.get(uid);
    if (!wallet) {
      wallet = {
        uid,
        balance: 0,
        lifetimePurchased: 0,
        lifetimeSpent: 0,
        ledger: [],
      };
      this.wallets.set(uid, wallet);
    }
    return wallet;
  }

  /**
   * Per-user serialized atomic credit wallet mutation with strict idempotency
   * and non-negative balance invariant to prevent double-spend under concurrency.
   */
  public async adjustCreditsAtomic(params: {
    uid: string;
    delta: number;
    reason: string;
    idempotencyKey: string;
    actor: string;
  }): Promise<{
    ok: boolean;
    code?: string;
    duplicate?: boolean;
    balance: number;
    entry?: CreditLedgerEntry;
  }> {
    const prev = this.walletLocks.get(params.uid) || Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => gate);
    this.walletLocks.set(params.uid, chained);

    await prev;
    try {
      const wallet = this.getWallet(params.uid);
      const dedupKey = `${params.uid}:${params.idempotencyKey}`;

      if (this.processedIdempotencyKeys.has(dedupKey)) {
        const existingEntry = wallet.ledger.find((l) => l.idempotencyKey === params.idempotencyKey);
        return {
          ok: true,
          duplicate: true,
          balance: wallet.balance,
          entry: existingEntry,
        };
      }

      const nextBalance = wallet.balance + params.delta;
      if (nextBalance < 0) {
        return {
          ok: false,
          code: 'INSUFFICIENT_CREDITS',
          balance: wallet.balance,
        };
      }

      wallet.balance = nextBalance;
      if (params.delta > 0) {
        wallet.lifetimePurchased += params.delta;
      } else if (params.delta < 0) {
        wallet.lifetimeSpent += Math.abs(params.delta);
      }

      const entry: CreditLedgerEntry = {
        id: `crd_${crypto.randomUUID().slice(0, 12)}`,
        uid: params.uid,
        delta: params.delta,
        balanceAfter: nextBalance,
        reason: params.reason.slice(0, 160),
        idempotencyKey: params.idempotencyKey.slice(0, 120),
        actor: params.actor.slice(0, 120),
        createdAt: Date.now(),
      };

      wallet.ledger.unshift(entry);
      if (wallet.ledger.length > 100) wallet.ledger.length = 100;
      this.processedIdempotencyKeys.add(dedupKey);
      if (this.processedIdempotencyKeys.size > 20_000) {
        const first = this.processedIdempotencyKeys.values().next().value;
        if (first) this.processedIdempotencyKeys.delete(first);
      }

      this.schedulePersistRuntimeState();
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entry.uid)) {
        this.syncSupabaseRow(
          'credit_transactions',
          {
            user_id: entry.uid,
            delta: entry.delta,
            balance_after: entry.balanceAfter,
            reason: entry.reason,
            idempotency_key: entry.idempotencyKey,
            actor: entry.actor,
            created_at: new Date(entry.createdAt).toISOString(),
          },
          'user_id,idempotency_key'
        );
      }

      return { ok: true, balance: wallet.balance, entry };
    } finally {
      release();
      if (this.walletLocks.get(params.uid) === chained) {
        this.walletLocks.delete(params.uid);
      }
    }
  }

  public recordError(source: ErrorLogEntry['source'], code: string, message: string): void {
    this.errorLogs.unshift({
      id: `err_${crypto.randomUUID().slice(0, 10)}`,
      source,
      code: code.slice(0, 64),
      message: message.slice(0, 260),
      createdAt: Date.now(),
    });
    if (this.errorLogs.length > 200) this.errorLogs.length = 200;
    this.schedulePersistRuntimeState();
  }

  public recordAudit(
    actorEmail: string,
    action: string,
    target: string,
    details: string,
    ipHash: string
  ): void {
    const entry: AuditLogEntry = {
      id: `aud_${crypto.randomUUID().slice(0, 10)}`,
      actorEmail,
      action,
      target,
      details: details.slice(0, 300),
      ipHash,
      createdAt: Date.now(),
    };
    this.auditLogs.unshift(entry);
    if (this.auditLogs.length > 500) this.auditLogs.length = 500;
    this.schedulePersistRuntimeState();
    this.syncSupabaseRow('audit_logs', {
      actor_email: entry.actorEmail,
      action: entry.action,
      target: entry.target,
      details: entry.details,
      ip_hash: entry.ipHash,
      created_at: new Date(entry.createdAt).toISOString(),
    });
  }

  public addFeedback(params: {
    uid: string;
    email: string;
    category: FeedbackTicket['category'];
    subject: string;
    message: string;
  }): FeedbackTicket {
    const now = Date.now();
    const ticket: FeedbackTicket = {
      id: `tkt_${crypto.randomUUID().slice(0, 10)}`,
      uid: params.uid,
      email: params.email,
      category: params.category,
      subject: params.subject.slice(0, 140),
      message: params.message.slice(0, 2000),
      status: 'open',
      adminNote: '',
      createdAt: now,
      updatedAt: now,
    };
    this.feedbackTickets.unshift(ticket);
    if (this.feedbackTickets.length > 300) this.feedbackTickets.length = 300;
    this.schedulePersistRuntimeState(true);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ticket.uid);
    this.syncSupabaseRow('feedback_tickets', {
      user_id: isUuid ? ticket.uid : null,
      email: ticket.email,
      category: ticket.category,
      subject: ticket.subject,
      message: ticket.message,
      status: ticket.status,
      admin_note: ticket.adminNote,
      created_at: new Date(ticket.createdAt).toISOString(),
      updated_at: new Date(ticket.updatedAt).toISOString(),
    });
    return ticket;
  }

  public getPublicMetaConfig(detectedGeo?: {
    countryCode: string | null;
    currency: SupportedCurrencyCode;
    source: 'cdn_header' | 'accept_language' | 'default';
  }) {
    return {
      version: this.config.appVersions,
      maintenance: this.config.maintenance,
      detectedGeo: detectedGeo || {
        countryCode: null,
        currency: 'USD' as SupportedCurrencyCode,
        source: 'default' as const,
      },
      featureFlags: {
        aiEnabled: this.config.featureFlags.aiEnabled,
        multimodalImportEnabled: this.config.featureFlags.multimodalImportEnabled,
        voiceInputEnabled: this.config.featureFlags.voiceInputEnabled,
        ocrEnabled: this.config.featureFlags.ocrEnabled,
        portfolioSitesEnabled: this.config.featureFlags.portfolioSitesEnabled,
        paymentsTestModeEnabled: this.config.featureFlags.paymentsTestModeEnabled,
        livePaymentsEnabled: this.config.featureFlags.livePaymentsEnabled,
        googlePlayBillingEnabled: this.config.featureFlags.googlePlayBillingEnabled,
        adsEnabled: this.config.featureFlags.adsEnabled,
        adsensePublisherId: this.config.featureFlags.adsEnabled
          ? this.config.featureFlags.adsensePublisherId
          : '',
        adsenseSlotDashboard: this.config.featureFlags.adsEnabled
          ? this.config.featureFlags.adsenseSlotDashboard
          : '',
        adsenseSlotTemplates: this.config.featureFlags.adsEnabled
          ? this.config.featureFlags.adsenseSlotTemplates
          : '',
        turnstileSiteKey: process.env.VITE_TURNSTILE_SITE_KEY || '',
      },
      templateTiers: this.config.templateTiers,
      pricingPacks: this.config.pricingPacks
        .filter((p) => p.active)
        .map((p) => ({
          ...p,
          localizedPrices: buildAllCurrencyPrices(p.priceInr),
        })),
      quotas: {
        guestDailyLimit: this.config.quotas.guestDailyLimit,
        freeDailyLimit: this.config.quotas.freeDailyLimit,
        proDailyLimit: this.config.quotas.proDailyLimit,
      },
    };
  }
}

export const platformStore = new PlatformStore();
