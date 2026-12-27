import { supportStore } from './supportStore.ts';
import express from 'express';
import { z } from 'zod';
import { type AiProviderId, platformStore } from './platformStore.ts';
import {
  checkRateLimit,
  getAdminMfaStatus,
  getTrustedClientIp,
  hashIdentifier,
  isAdminUser,
  issueAdminMfaSessionToken,
  revokeAdminMfaSessionToken,
  verifyAdminMfaSessionToken,
  verifyAdminTotpCode,
  verifyBearerAuth,
  type VerifiedUser,
} from './security.ts';

interface AdminRequest extends express.Request {
  adminUser?: VerifiedUser;
  ipHash?: string;
}

const adminRouter = express.Router();

// Middleware 1: Cryptographic Auth + Admin Email Allowlist + Strict Rate Limit
adminRouter.use(async (req: AdminRequest, res, next) => {
  const ip = getTrustedClientIp(req);
  const ipHash = hashIdentifier(ip);
  req.ipHash = ipHash;

  const rl = checkRateLimit('admin', ipHash, 60, 60_000);
  if (!rl.allowed) {
    res.status(429).json({
      ok: false,
      code: 'RATE_LIMITED',
      message: `Too many admin requests. Retry in ${rl.retryAfterSec}s.`,
    });
    return;
  }

  const user = await verifyBearerAuth(req.header('authorization'));
  if (!user) {
    res.status(401).json({
      ok: false,
      code: 'UNAUTHORIZED',
      message: 'Valid authenticated session required.',
    });
    return;
  }

  if (!isAdminUser(user)) {
    platformStore.recordAudit(
      user.email || user.uid,
      'ADMIN_ACCESS_DENIED',
      req.path,
      'Non-admin user attempted to access admin endpoint',
      ipHash
    );
    res.status(403).json({
      ok: false,
      code: 'FORBIDDEN',
      message: 'Administrator access is restricted to authorized accounts.',
    });
    return;
  }

  req.adminUser = user;
  next();
});

// Admin MFA status & enrollment info (returns TOTP enrollment URI ONLY to verified admin)
adminRouter.get('/mfa/status', (req: AdminRequest, res) => {
  const user = req.adminUser!;
  const sessionToken = req.header('x-admin-session');
  const mfaVerified = verifyAdminMfaSessionToken(sessionToken, user.uid);
  const status = getAdminMfaStatus(user.email);
  res.json({
    ok: true,
    adminEmail: user.email,
    mfaVerified,
    mfa: status,
  });
});

// Verify 6-digit TOTP code and issue 30-minute signed admin session token
adminRouter.post('/mfa/verify', (req: AdminRequest, res) => {
  const user = req.adminUser!;
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const rlUser = checkRateLimit('admin-mfa', user.uid, 8, 5 * 60_000);
  const rlIp = checkRateLimit('admin-mfa-ip', req.ipHash || 'unknown', 10, 5 * 60_000);
  if (!rlUser.allowed || !rlIp.allowed) {
    const waitSec = Math.max(rlUser.retryAfterSec, rlIp.retryAfterSec);
    res.status(429).json({
      ok: false,
      code: 'MFA_RATE_LIMITED',
      message: `Too many MFA attempts. Wait ${waitSec}s before trying again.`,
    });
    return;
  }

  if (!verifyAdminTotpCode(code, user.uid)) {
    platformStore.recordAudit(
      user.email,
      'ADMIN_MFA_FAILED',
      '/api/v1/admin/mfa/verify',
      'Invalid or replayed 6-digit TOTP code',
      req.ipHash || ''
    );
    res.status(401).json({
      ok: false,
      code: 'INVALID_MFA_CODE',
      message: 'Invalid 6-digit authenticator code.',
    });
    return;
  }

  const session = issueAdminMfaSessionToken(user.uid, user.email);
  platformStore.recordAudit(
    user.email,
    'ADMIN_MFA_VERIFIED',
    '/api/v1/admin/mfa/verify',
    'Admin step-up MFA session granted',
    req.ipHash || ''
  );

  res.json({
    ok: true,
    adminSessionToken: session.token,
    expiresAt: session.expiresAt,
  });
});

// Revoke current admin MFA step-up session token immediately
adminRouter.post('/mfa/logout', (req: AdminRequest, res) => {
  const user = req.adminUser!;
  revokeAdminMfaSessionToken(req.header('x-admin-session'));
  platformStore.recordAudit(
    user.email,
    'ADMIN_MFA_LOGOUT',
    '/api/v1/admin/mfa/logout',
    'Admin step-up MFA session revoked',
    req.ipHash || ''
  );
  res.json({ ok: true });
});

// Middleware 2: Require verified MFA step-up session for all remaining admin read/write routes
adminRouter.use((req: AdminRequest, res, next) => {
  const user = req.adminUser!;
  const sessionToken = req.header('x-admin-session');
  if (!verifyAdminMfaSessionToken(sessionToken, user.uid)) {
    res.status(403).json({
      ok: false,
      code: 'MFA_REQUIRED',
      message: 'Complete Admin TOTP MFA verification to access the control panel.',
    });
    return;
  }
  next();
});

// Complete Admin Control Plane Snapshot (strictly real runtime metrics; zero mocked numbers)
adminRouter.get('/overview', async (_req: AdminRequest, res) => {
  const storage = supportStore();
  const tickets = storage ? await storage.list().catch(() => null) : platformStore.feedbackTickets.slice(0, 80);
  platformStore.rollDailyTelemetryIfNeeded();

  const providers = platformStore.config.providers.map((p) => {
    const health = platformStore.providerHealth.get(p.id);
    return {
      ...p,
      configured: platformStore.isProviderConfigured(p.id),
      health: health || null,
    };
  });

  const totalInputTokensEst = providers.reduce(
    (sum, p) => sum + (p.health?.estimatedInputTokens || 0),
    0
  );
  const totalOutputTokensEst = providers.reduce(
    (sum, p) => sum + (p.health?.estimatedOutputTokens || 0),
    0
  );
  // Transparent estimated cost (free-tier usage = ₹0 actual spend; reference pay-as-you-go estimate shown separately)
  const referenceEstimatedUsd = Number(
    ((totalInputTokensEst * 0.0000001 + totalOutputTokensEst * 0.0000004)).toFixed(4)
  );

  const users = Array.from(platformStore.users.values()).map((u) => ({
    ...u,
    creditsBalance: platformStore.getWallet(u.uid).balance,
  }));

  const payments = Array.from(platformStore.payments.values()).sort(
    (a, b) => b.createdAt - a.createdAt
  );

  res.json({
    ok: true,
    generatedAt: Date.now(),
    metrics: {
      uptimeSec: Math.floor((Date.now() - platformStore.telemetry.serverStartedAt) / 1000),
      totalApiRequests: platformStore.telemetry.totalApiRequests,
      aiRequestsTotal: platformStore.telemetry.aiRequestsTotal,
      aiRequestsToday: platformStore.telemetry.aiRequestsToday,
      aiCacheHits: platformStore.telemetry.aiCacheHits,
      aiFallbacksTriggered: platformStore.telemetry.aiFallbacksTriggered,
      aiErrorsTotal: platformStore.telemetry.aiErrorsTotal,
      resumeCreates: platformStore.telemetry.resumeCreates,
      resumeExports: platformStore.telemetry.resumeExports,
      observedUsersCount: platformStore.users.size,
      activeUsersTodayCount: platformStore.telemetry.activeUserHashesToday.size,
      estimatedTokensIn: totalInputTokensEst,
      estimatedTokensOut: totalOutputTokensEst,
      referenceEstimatedUsd,
      isCostEstimated: true,
      actualMonthlyBudgetMode: '₹0 Free Tier',
      infrastructureStatus: {
        runtime:
          process.env.NODE_ENV === 'production'
            ? `Express + Static Dist (Node ${process.version})`
            : `Express + Vite (Local Node ${process.version})`,
        databaseActive: storage ? 'Firestore + Supabase support' : 'Firebase Firestore',
        supabaseConfigured: Boolean(storage),
        razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
        turnstileConfigured: Boolean(process.env.TURNSTILE_SECRET_KEY),
        databaseUsageNote: process.env.SUPABASE_URL
          ? 'Live storage/row usage available in Supabase Dashboard.'
          : 'Firebase runtime active; Supabase metrics become live once SUPABASE_URL is connected.',
      },
    },
    providers,
    quotas: platformStore.config.quotas,
    featureFlags: platformStore.config.featureFlags,
    maintenance: platformStore.config.maintenance,
    templateTiers: platformStore.config.templateTiers,
    pricingPacks: platformStore.config.pricingPacks,
    appVersions: platformStore.config.appVersions,
    users,
    payments,
    errorLogs: platformStore.errorLogs.slice(0, 60),
    auditLogs: platformStore.auditLogs.slice(0, 80),
    feedbackTickets: tickets ?? [],
    feedbackUnavailable: tickets === null || (!storage && process.env.VERCEL === '1'),
  });
});

// Update AI Provider settings (enable/disable, priority, models, timeout — NEVER accepts raw API keys in UI)
const providerPatchSchema = z.object({
  id: z.enum(['gemini', 'groq', 'openrouter', 'cloudflare_ai']),
  enabled: z.boolean().optional(),
  priority: z.number().int().min(1).max(10).optional(),
  primaryModel: z.string().min(2).max(120).optional(),
  lightModel: z.string().min(2).max(120).optional(),
  timeoutMs: z.number().int().min(3000).max(60000).optional(),
  resetCircuitBreaker: z.boolean().optional(),
});

adminRouter.patch('/providers', (req: AdminRequest, res) => {
  const parsed = providerPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid provider settings.' });
    return;
  }
  const data = parsed.data;
  const target = platformStore.config.providers.find((p) => p.id === data.id);
  if (!target) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Provider not found.' });
    return;
  }

  if (typeof data.enabled === 'boolean') target.enabled = data.enabled;
  if (typeof data.priority === 'number') target.priority = data.priority;
  if (data.primaryModel) target.primaryModel = data.primaryModel.trim();
  if (data.lightModel) target.lightModel = data.lightModel.trim();
  if (typeof data.timeoutMs === 'number') target.timeoutMs = data.timeoutMs;

  if (data.resetCircuitBreaker) {
    const h = platformStore.providerHealth.get(data.id as AiProviderId);
    if (h) {
      h.circuitState = 'closed';
      h.consecutiveFailures = 0;
      h.openedAt = null;
      h.lastError = null;
    }
  }

  platformStore.persistConfig();
  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_AI_PROVIDER',
    data.id,
    JSON.stringify({ enabled: target.enabled, priority: target.priority, primaryModel: target.primaryModel }),
    req.ipHash || ''
  );

  res.json({ ok: true, provider: target });
});

// Update AI quotas & concurrency caps
const quotasPatchSchema = z.object({
  guestDailyLimit: z.number().int().min(0).max(100).optional(),
  freeDailyLimit: z.number().int().min(0).max(500).optional(),
  freeMonthlyLimit: z.number().int().min(0).max(10000).optional(),
  proDailyLimit: z.number().int().min(0).max(2000).optional(),
  proMonthlyLimit: z.number().int().min(0).max(50000).optional(),
  globalDailyCap: z.number().int().min(0).max(100000).optional(),
  maxConcurrentAi: z.number().int().min(1).max(200).optional(),
});

adminRouter.patch('/quotas', (req: AdminRequest, res) => {
  const parsed = quotasPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid quota values.' });
    return;
  }
  platformStore.config.quotas = { ...platformStore.config.quotas, ...parsed.data };
  platformStore.persistConfig();
  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_QUOTAS',
    'quotas',
    JSON.stringify(parsed.data),
    req.ipHash || ''
  );
  res.json({ ok: true, quotas: platformStore.config.quotas });
});

// Update Feature Flags & Ad Controls
const featureFlagsPatchSchema = z.object({
  aiEnabled: z.boolean().optional(),
  multimodalImportEnabled: z.boolean().optional(),
  voiceInputEnabled: z.boolean().optional(),
  ocrEnabled: z.boolean().optional(),
  portfolioSitesEnabled: z.boolean().optional(),
  paymentsTestModeEnabled: z.boolean().optional(),
  livePaymentsEnabled: z.boolean().optional(),
  googlePlayBillingEnabled: z.boolean().optional(),
  adsEnabled: z.boolean().optional(),
  adsensePublisherId: z
    .string()
    .trim()
    .regex(/^$|^ca-pub-\d{10,20}$/, 'Publisher ID must match ca-pub-XXXXXXXXXXXXXXXX')
    .optional(),
  adsenseSlotDashboard: z
    .string()
    .trim()
    .regex(/^$|^\d{6,20}$/, 'Ad slot ID must be numeric')
    .optional(),
  adsenseSlotTemplates: z
    .string()
    .trim()
    .regex(/^$|^\d{6,20}$/, 'Ad slot ID must be numeric')
    .optional(),
  turnstileRequired: z.boolean().optional(),
});

adminRouter.patch('/feature-flags', (req: AdminRequest, res) => {
  const parsed = featureFlagsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid feature flag payload.' });
    return;
  }
  platformStore.config.featureFlags = { ...platformStore.config.featureFlags, ...parsed.data };
  platformStore.persistConfig();
  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_FEATURE_FLAGS',
    'featureFlags',
    JSON.stringify(parsed.data),
    req.ipHash || ''
  );
  res.json({ ok: true, featureFlags: platformStore.config.featureFlags });
});

// Update Maintenance Mode
const maintenancePatchSchema = z.object({
  enabled: z.boolean(),
  message: z.string().min(5).max(400),
  allowManualEditing: z.boolean().default(true),
});

adminRouter.patch('/maintenance', (req: AdminRequest, res) => {
  const parsed = maintenancePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid maintenance config.' });
    return;
  }
  platformStore.config.maintenance = parsed.data;
  platformStore.persistConfig();
  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_MAINTENANCE',
    'maintenance',
    JSON.stringify(parsed.data),
    req.ipHash || ''
  );
  res.json({ ok: true, maintenance: platformStore.config.maintenance });
});

// Toggle Template Free / Pro Tier
const templateTierSchema = z.object({
  templateId: z.string().min(2).max(50).regex(/^[a-z0-9_-]+$/i),
  tier: z.enum(['free', 'pro']),
});

adminRouter.patch('/templates', (req: AdminRequest, res) => {
  const parsed = templateTierSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid template tier payload.' });
    return;
  }
  platformStore.config.templateTiers[parsed.data.templateId] = parsed.data.tier;
  platformStore.persistConfig();
  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_TEMPLATE_TIER',
    parsed.data.templateId,
    `Set tier to ${parsed.data.tier}`,
    req.ipHash || ''
  );
  res.json({ ok: true, templateTiers: platformStore.config.templateTiers });
});

// Update Pricing Packs
const pricingPackSchema = z.object({
  id: z.string().min(2).max(40),
  priceInr: z.number().min(0).max(100000),
  creditsGranted: z.number().int().min(0).max(10000),
  active: z.boolean(),
});

adminRouter.patch('/pricing', (req: AdminRequest, res) => {
  const parsed = pricingPackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid pricing pack update.' });
    return;
  }
  const target = platformStore.config.pricingPacks.find((p) => p.id === parsed.data.id);
  if (!target) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Pricing pack not found.' });
    return;
  }
  target.priceInr = parsed.data.priceInr;
  target.creditsGranted = parsed.data.creditsGranted;
  target.active = parsed.data.active;
  platformStore.persistConfig();
  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_PRICING_PACK',
    target.id,
    JSON.stringify(parsed.data),
    req.ipHash || ''
  );
  res.json({ ok: true, pricingPacks: platformStore.config.pricingPacks });
});

// Adjust User Plan, Status, or AI Credits
const userAdminPatchSchema = z.object({
  uid: z.string().min(2).max(128),
  plan: z.enum(['free', 'pro']).optional(),
  adFree: z.boolean().optional(),
  status: z.enum(['active', 'suspended']).optional(),
  creditsDelta: z.number().int().min(-10000).max(10000).optional(),
  reason: z.string().max(160).optional(),
  idempotencyKey: z.string().min(4).max(120).optional(),
});

adminRouter.patch('/users', async (req: AdminRequest, res) => {
  const parsed = userAdminPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid user management payload.' });
    return;
  }
  const d = parsed.data;
  const userRec = platformStore.touchUser(d.uid, '');
  if (d.plan) userRec.plan = d.plan;
  if (typeof d.adFree === 'boolean') userRec.adFree = d.adFree;
  if (d.status) userRec.status = d.status;

  let walletBalance = platformStore.getWallet(d.uid).balance;
  if (typeof d.creditsDelta === 'number' && d.creditsDelta !== 0) {
    const creditRes = await platformStore.adjustCreditsAtomic({
      uid: d.uid,
      delta: d.creditsDelta,
      reason: d.reason || 'Admin adjustment',
      idempotencyKey: d.idempotencyKey || `admin_${req.adminUser!.uid}_${Date.now()}`,
      actor: req.adminUser!.email,
    });
    if (!creditRes.ok) {
      res.status(400).json({
        ok: false,
        code: creditRes.code || 'CREDIT_ERROR',
        message: 'Could not adjust credits (balance cannot go below 0).',
      });
      return;
    }
    walletBalance = creditRes.balance;
  }

  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_USER',
    d.uid,
    JSON.stringify({ plan: userRec.plan, status: userRec.status, creditsDelta: d.creditsDelta || 0 }),
    req.ipHash || ''
  );

  res.json({ ok: true, user: { ...userRec, creditsBalance: walletBalance } });
});

// Update App Version Config (Web + Native Android Min/Latest Version Control)
const appVersionSchema = z.object({
  webVersion: z.string().min(3).max(32),
  androidMinVersionCode: z.number().int().min(1).max(999999),
  androidLatestVersionCode: z.number().int().min(1).max(999999),
  androidMinVersionName: z.string().min(3).max(32),
  androidLatestVersionName: z.string().min(3).max(32),
  forceUpdateMessage: z.string().max(300),
  releaseNotes: z.string().max(600),
});

adminRouter.patch('/app-versions', (req: AdminRequest, res) => {
  const parsed = appVersionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid app version fields.' });
    return;
  }
  platformStore.config.appVersions = parsed.data;
  platformStore.persistConfig();
  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_APP_VERSIONS',
    'appVersions',
    JSON.stringify({ web: parsed.data.webVersion, androidLatest: parsed.data.androidLatestVersionName }),
    req.ipHash || ''
  );
  res.json({ ok: true, appVersions: platformStore.config.appVersions });
});

// Triage User Feedback / Support Tickets
const feedbackPatchSchema = z.object({
  id: z.string().min(3).max(64),
  status: z.enum(['open', 'in_progress', 'resolved']),
  adminNote: z.string().max(500).default(''),
});

adminRouter.patch('/feedback', async (req: AdminRequest, res) => {
  const parsed = feedbackPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Invalid feedback update.' });
    return;
  }
  const storage = supportStore();
  const ticket = storage
    ? await storage.update(parsed.data.id, parsed.data.status, parsed.data.adminNote).catch(() => null)
    : platformStore.feedbackTickets.find(t => t.id === parsed.data.id);
  if (ticket === null) {
    res.status(503).json({ ok: false, message: 'Could not save the ticket update.' });
    return;
  }
  if (!ticket) {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Ticket not found.' });
    return;
  }
  if (!storage) {
    ticket.status = parsed.data.status;
    ticket.adminNote = parsed.data.adminNote;
    ticket.updatedAt = Date.now();
    platformStore.schedulePersistRuntimeState(true);
  }
  platformStore.recordAudit(
    req.adminUser!.email,
    'UPDATE_FEEDBACK_TICKET',
    ticket.id,
    `Status set to ${ticket.status}`,
    req.ipHash || ''
  );
  res.json({ ok: true, ticket });
});

export { adminRouter };
