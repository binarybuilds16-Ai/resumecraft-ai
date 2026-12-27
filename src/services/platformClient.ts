import { usageChoice } from './consent';
import { auth } from './firebase';

const ADMIN_SESSION_STORAGE_KEY = 'rc_admin_mfa_session';

export interface PublicMetaConfig {
  version: {
    webVersion: string;
    androidMinVersionCode: number;
    androidLatestVersionCode: number;
    androidMinVersionName: string;
    androidLatestVersionName: string;
    forceUpdateMessage: string;
    releaseNotes: string;
  };
  maintenance: {
    enabled: boolean;
    message: string;
    allowManualEditing: boolean;
  };
  detectedGeo?: {
    countryCode: string | null;
    currency: string;
    source: 'cdn_header' | 'accept_language' | 'default';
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
    turnstileSiteKey: string;
  };
  templateTiers: Record<string, 'free' | 'pro'>;
  pricingPacks: Array<{
    id: string;
    name: string;
    type: 'subscription' | 'credits';
    priceInr: number;
    localizedPrices?: Record<string, { amount: number; minorUnits: number; formatted: string }>;
    creditsGranted: number;
    durationDays: number;
    active: boolean;
    description: string;
  }>;
  quotas: {
    guestDailyLimit: number;
    freeDailyLimit: number;
    proDailyLimit: number;
  };
}

export interface WalletResponse {
  ok: boolean;
  plan?: 'free' | 'pro';
  adFree?: boolean;
  wallet?: {
    balance: number;
    lifetimePurchased: number;
    lifetimeSpent: number;
    ledger: Array<{
      id: string;
      delta: number;
      balanceAfter: number;
      reason: string;
      createdAt: number;
    }>;
  };
  message?: string;
}

let cachedMeta: { data: PublicMetaConfig; fetchedAt: number } | null = null;

async function buildAuthHeaders(includeAdminSession = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (user) {
    try {
      headers.Authorization = `Bearer ${await user.getIdToken()}`;
    } catch {
      // ignore
    }
  }
  if (includeAdminSession) {
    try {
      const token = sessionStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
      if (token) headers['X-Admin-Session'] = token;
    } catch {
      // ignore
    }
  }
  return headers;
}

export async function fetchAdminAccess(): Promise<boolean> {
  const headers = await buildAuthHeaders();
  if (!headers.Authorization) return false;
  const res = await fetch('/api/v1/me/access', { headers, cache: 'no-store' });
  return res.ok && (await res.json()).admin === true;
}

export function saveAdminSessionToken(token: string): void {
  try {
    sessionStorage.setItem(ADMIN_SESSION_STORAGE_KEY, token);
  } catch {
    // ignore
  }
}

export function clearAdminSessionToken(): void {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export async function fetchPublicMetaConfig(force = false): Promise<PublicMetaConfig | null> {
  if (!force && cachedMeta && Date.now() - cachedMeta.fetchedAt < 30_000) {
    return cachedMeta.data;
  }
  try {
    const res = await fetch('/api/v1/meta/config');
    if (!res.ok) return null;
    const json = (await res.json()) as { ok: boolean; config?: PublicMetaConfig };
    if (json.ok && json.config) {
      cachedMeta = { data: json.config, fetchedAt: Date.now() };
      return json.config;
    }
  } catch {
    // Offline or backend unavailable — app continues working locally
  }
  return null;
}

export async function fetchWallet(): Promise<WalletResponse | null> {
  try {
    const headers = await buildAuthHeaders(false);
    const res = await fetch('/api/v1/wallet', { headers });
    return (await res.json()) as WalletResponse;
  } catch {
    return null;
  }
}

export async function createRazorpayOrderClient(packId: string, currency?: string) {
  const headers = await buildAuthHeaders(false);
  const res = await fetch('/api/v1/billing/razorpay/order', {
    method: 'POST',
    headers,
    body: JSON.stringify({ packId, currency }),
  });
  return (await res.json()) as {
    ok: boolean;
    mode?: 'test' | 'live' | 'sandbox_unconfigured';
    keyId?: string | null;
    order?: {
      id: string;
      amount: number;
      displayAmount?: string;
      currency: string;
      packId: string;
      packName: string;
    };
    message?: string;
    code?: string;
  };
}

export async function verifyRazorpayPaymentClient(payload: {
  orderId: string;
  paymentId: string;
  signature: string;
}) {
  const headers = await buildAuthHeaders(false);
  const res = await fetch('/api/v1/billing/razorpay/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return (await res.json()) as {
    ok: boolean;
    entitlements?: { plan: 'free' | 'pro'; adFree: boolean; balance: number };
    message?: string;
  };
}

export async function restorePurchasesClient() {
  const headers = await buildAuthHeaders(false);
  const res = await fetch('/api/v1/billing/restore', { method: 'POST', headers });
  return (await res.json()) as {
    ok: boolean;
    restoredCount?: number;
    entitlements?: { plan: 'free' | 'pro'; adFree: boolean; balance: number };
    message?: string;
  };
}

export async function submitUserFeedback(payload: {
  category: 'bug' | 'feature' | 'billing' | 'general';
  subject: string;
  message: string;
  contactEmail?: string;
  contactName?: string;
}) {
  const headers = await buildAuthHeaders(false);
  const res = await fetch('/api/v1/feedback', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return (await res.json()) as { ok: boolean; ticketId?: string; message?: string };
}

export function trackPlatformTelemetry(payload: {
  event: 'resume_created' | 'resume_exported' | 'client_error';
  format?: 'pdf' | 'docx' | 'txt' | 'html' | 'json';
  code?: string;
  message?: string;
}): void {
  try {
    if (usageChoice() !== 'allow') return;
    void fetch('/api/v1/telemetry/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: payload.event, format: payload.format }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Non-blocking telemetry
  }
}

export async function adminApiRequest<T = Record<string, unknown>>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown } = {}
): Promise<{ status: number; data: T }> {
  const headers = await buildAuthHeaders(true);
  const res = await fetch(`/api/v1/admin${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}
