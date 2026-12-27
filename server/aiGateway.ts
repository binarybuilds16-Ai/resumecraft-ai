import crypto from 'node:crypto';
import { type AiProviderId, platformStore } from './platformStore.ts';
import { checkRateLimit, hashIdentifier, structuredLog, verifyBearerAuth } from './security.ts';
import { verifyGroundedNumbers } from './ai/prompts.ts';
import { executeWithFailover } from './ai/providers.ts';
import { type AiActionType, type AiRequestPayload, aiRequestSchema } from './ai/schemas.ts';

export { aiRequestSchema, verifyGroundedNumbers };
export type { AiActionType, AiRequestPayload };

let inFlightAiCount = 0;
let lastBudgetAlertKey = '';

interface CacheEntry {
  result: unknown;
  providerUsed: AiProviderId;
  expiresAt: number;
}

const responseCache = new Map<string, CacheEntry>();
const inFlightDedup = new Map<
  string,
  Promise<{ result: unknown; providerUsed: AiProviderId; guardrailWarning?: string }>
>();
const guestDailyUsage = new Map<string, { date: string; count: number }>();
const MAX_USAGE_ENTRIES = 10_000;

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getGuestUsage(callerKey: string): { date: string; count: number } {
  const today = getTodayIso();
  if (guestDailyUsage.size >= MAX_USAGE_ENTRIES) {
    for (const [k, v] of guestDailyUsage.entries()) {
      if (v.date !== today) guestDailyUsage.delete(k);
      if (guestDailyUsage.size < MAX_USAGE_ENTRIES * 0.8) break;
    }
    if (guestDailyUsage.size >= MAX_USAGE_ENTRIES) {
      const oldest = guestDailyUsage.keys().next().value;
      if (oldest) guestDailyUsage.delete(oldest);
    }
  }
  const current = guestDailyUsage.get(callerKey);
  if (!current || current.date !== today) {
    const fresh = { date: today, count: 0 };
    guestDailyUsage.set(callerKey, fresh);
    return fresh;
  }
  return current;
}

async function resolveCaller(authHeader: string | undefined, fallbackIp: string) {
  const verified = await verifyBearerAuth(authHeader);
  if (verified && verified.emailVerified) {
    const userRec = platformStore.touchUser(verified.uid, verified.email);
    return {
      callerKey: `user:${verified.uid}`,
      uid: verified.uid,
      email: verified.email,
      isAuthenticated: true,
      userRec,
    };
  }
  return {
    callerKey: `guest:${hashIdentifier(fallbackIp || 'anon')}`,
    uid: null,
    email: '',
    isAuthenticated: false,
    userRec: null,
  };
}

export async function handleAiAction(params: {
  body: unknown;
  authHeader?: string;
  ip?: string;
  verifiedUser?: import('./security.ts').VerifiedUser | null;
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  if (!platformStore.config.featureFlags.aiEnabled) {
    return {
      status: 503,
      payload: {
        ok: false,
        code: 'AI_DISABLED',
        message: 'AI features are temporarily paused by the administrator. Manual resume editing remains fully available.',
      },
    };
  }

  const parsedReq = aiRequestSchema.safeParse(params.body);
  if (!parsedReq.success) {
    return {
      status: 400,
      payload: {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Invalid AI request payload. Please check input length and fields.',
      },
    };
  }

  const reqData = parsedReq.data;
  const caller =
    params.verifiedUser !== undefined
      ? params.verifiedUser && params.verifiedUser.emailVerified
        ? {
            callerKey: `user:${params.verifiedUser.uid}`,
            uid: params.verifiedUser.uid,
            email: params.verifiedUser.email,
            isAuthenticated: true,
            userRec: platformStore.touchUser(params.verifiedUser.uid, params.verifiedUser.email),
          }
        : {
            callerKey: `guest:${hashIdentifier(params.ip || 'guest')}`,
            uid: null,
            email: '',
            isAuthenticated: false,
            userRec: null,
          }
      : await resolveCaller(params.authHeader, params.ip || 'guest');

  if (caller.userRec?.status === 'suspended') {
    return {
      status: 403,
      payload: {
        ok: false,
        code: 'ACCOUNT_SUSPENDED',
        message: 'This account is currently restricted from AI actions.',
      },
    };
  }

  const burst = checkRateLimit('ai', caller.callerKey, caller.isAuthenticated ? 25 : 8, 60_000);
  if (!burst.allowed) {
    return {
      status: 429,
      payload: {
        ok: false,
        code: 'RATE_LIMITED',
        message: `Too many requests in a short period. Please wait ${burst.retryAfterSec}s and try again.`,
      },
    };
  }

  platformStore.rollDailyTelemetryIfNeeded();
  const quotas = platformStore.config.quotas;
  const dailyLimit = caller.isAuthenticated
    ? caller.userRec?.plan === 'pro'
      ? quotas.proDailyLimit
      : quotas.freeDailyLimit
    : quotas.guestDailyLimit;
  const monthlyLimit = caller.userRec?.plan === 'pro' ? quotas.proMonthlyLimit : quotas.freeMonthlyLimit;

  const usedToday = caller.isAuthenticated
    ? caller.userRec!.aiUsedToday
    : getGuestUsage(caller.callerKey).count;
  const usedMonth = caller.isAuthenticated ? caller.userRec!.aiUsedMonth : usedToday;

  // Scope cache key to callerKey to prevent cross-user response disclosure (RC-003)
  const cacheHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        caller: caller.callerKey,
        action: reqData.action,
        text: reqData.text.trim(),
        context: reqData.context || {},
        imageHash: reqData.imageData
          ? crypto.createHash('sha256').update(reqData.imageData.base64).digest('hex')
          : undefined,
      })
    )
    .digest('hex');

  const cached = responseCache.get(cacheHash);
  if (cached && cached.expiresAt > Date.now()) {
    platformStore.telemetry.aiCacheHits += 1;
    return {
      status: 200,
      payload: {
        ok: true,
        cached: true,
        provider: cached.providerUsed,
        result: cached.result,
        usage: { used: usedToday, limit: dailyLimit },
      },
    };
  }

  if (platformStore.telemetry.aiRequestsToday >= quotas.globalDailyCap) {
    return {
      status: 503,
      payload: {
        ok: false,
        code: 'GLOBAL_BUDGET_CAP',
        message:
          'Daily AI capacity has been reached for today. Manual resume editing, templates, ATS checks, and PDF/DOCX exports continue working normally.',
        usage: { used: usedToday, limit: dailyLimit },
      },
    };
  }

  let spentCredit = false;
  let reservedQuota = false;
  const quotaExceeded = usedToday >= dailyLimit || (caller.isAuthenticated && usedMonth >= monthlyLimit);
  if (quotaExceeded) {
    if (caller.isAuthenticated && caller.uid && reqData.useCreditIfQuotaExceeded !== false) {
      const wallet = platformStore.getWallet(caller.uid);
      if (wallet.balance > 0) {
        const debitKey = reqData.idempotencyKey || `ai_${cacheHash.slice(0, 20)}_${Date.now()}`;
        const debit = await platformStore.adjustCreditsAtomic({
          uid: caller.uid,
          delta: -1,
          reason: `AI action: ${reqData.action}`,
          idempotencyKey: debitKey,
          actor: caller.uid,
        });
        if (debit.ok) {
          spentCredit = true;
        }
      }
    }

    if (!spentCredit) {
      return {
        status: 429,
        payload: {
          ok: false,
          code: 'QUOTA_EXCEEDED',
          message: caller.isAuthenticated
            ? `You have reached your AI limit (${dailyLimit}/day). Use AI credits or wait until tomorrow — manual editing remains unlimited.`
            : `Guest mode includes ${dailyLimit} AI actions per day. Sign in free for up to ${quotas.freeDailyLimit} daily actions.`,
          usage: { used: usedToday, limit: dailyLimit },
        },
      };
    }
  } else {
    // Reserve quota synchronously before awaiting upstream AI to prevent parallel bypass (RC-003)
    if (caller.isAuthenticated && caller.userRec) {
      caller.userRec.aiUsedToday += 1;
      caller.userRec.aiUsedMonth += 1;
    } else {
      const gUsage = getGuestUsage(caller.callerKey);
      gUsage.count += 1;
      guestDailyUsage.set(caller.callerKey, gUsage);
    }
    reservedQuota = true;
  }

  if (inFlightAiCount >= quotas.maxConcurrentAi && !inFlightDedup.has(cacheHash)) {
    if (reservedQuota) {
      if (caller.isAuthenticated && caller.userRec) {
        caller.userRec.aiUsedToday = Math.max(0, caller.userRec.aiUsedToday - 1);
        caller.userRec.aiUsedMonth = Math.max(0, caller.userRec.aiUsedMonth - 1);
      } else {
        const gUsage = getGuestUsage(caller.callerKey);
        gUsage.count = Math.max(0, gUsage.count - 1);
        guestDailyUsage.set(caller.callerKey, gUsage);
      }
    } else if (spentCredit && caller.uid) {
      await platformStore.adjustCreditsAtomic({
        uid: caller.uid,
        delta: 1,
        reason: `Automatic refund: server busy (${reqData.action})`,
        idempotencyKey: `refund_busy_${cacheHash.slice(0, 16)}_${Date.now()}`,
        actor: 'system',
      });
    }
    return {
      status: 503,
      payload: {
        ok: false,
        code: 'AI_BUSY',
        message: 'AI servers are handling high traffic right now. Please retry in a few seconds.',
      },
    };
  }

  try {
    let promise = inFlightDedup.get(cacheHash);
    const isOwnerOfFlight = !promise;
    if (!promise) {
      inFlightAiCount += 1;
      promise = executeWithFailover(reqData).finally(() => {
        inFlightAiCount = Math.max(0, inFlightAiCount - 1);
        inFlightDedup.delete(cacheHash);
      });
      inFlightDedup.set(cacheHash, promise);
    }

    const { result: finalResult, providerUsed, guardrailWarning } = await promise;

    platformStore.telemetry.aiRequestsTotal += 1;
    if (isOwnerOfFlight) {
      platformStore.telemetry.aiRequestsToday += 1;
      const cap = quotas.globalDailyCap;
      if (cap > 0) {
        const todayCount = platformStore.telemetry.aiRequestsToday;
        const pct = Math.floor((todayCount / cap) * 100);
        const dayKey = getTodayIso();
        const threshold = pct >= 100 ? 100 : pct >= 95 ? 95 : pct >= 80 ? 80 : 0;
        if (threshold > 0 && lastBudgetAlertKey !== `${dayKey}:${threshold}`) {
          lastBudgetAlertKey = `${dayKey}:${threshold}`;
          structuredLog('warn', 'ai_budget_alert', { thresholdPct: threshold, todayCount, globalDailyCap: cap });
          if (threshold >= 100) {
            platformStore.recordError('ai_gateway', 'BUDGET_CAP_REACHED', `Daily AI budget cap (${cap}) reached.`);
          }
        }
      }
    }

    if (responseCache.size > 500) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey) responseCache.delete(oldestKey);
    }
    responseCache.set(cacheHash, {
      result: finalResult,
      providerUsed,
      expiresAt: Date.now() + 1000 * 60 * 60 * 12,
    });

    const newUsed = caller.isAuthenticated
      ? caller.userRec!.aiUsedToday
      : getGuestUsage(caller.callerKey).count;

    return {
      status: 200,
      payload: {
        ok: true,
        cached: false,
        provider: providerUsed,
        creditUsed: spentCredit,
        result: finalResult,
        guardrailWarning,
        usage: { used: newUsed, limit: dailyLimit },
      },
    };
  } catch (err) {
    if (reservedQuota) {
      if (caller.isAuthenticated && caller.userRec) {
        caller.userRec.aiUsedToday = Math.max(0, caller.userRec.aiUsedToday - 1);
        caller.userRec.aiUsedMonth = Math.max(0, caller.userRec.aiUsedMonth - 1);
      } else {
        const gUsage = getGuestUsage(caller.callerKey);
        gUsage.count = Math.max(0, gUsage.count - 1);
        guestDailyUsage.set(caller.callerKey, gUsage);
      }
    }
    if (spentCredit && caller.uid) {
      await platformStore.adjustCreditsAtomic({
        uid: caller.uid,
        delta: 1,
        reason: `Automatic refund: failed ${reqData.action}`,
        idempotencyKey: `refund_${cacheHash.slice(0, 16)}_${Date.now()}`,
        actor: 'system',
      });
    }

    platformStore.telemetry.aiErrorsTotal += 1;
    const msg = err instanceof Error ? err.message : 'Unknown error';
    if (msg === 'NO_PROVIDER_CONFIGURED' || msg === 'MISSING_API_KEY') {
      return {
        status: 503,
        payload: {
          ok: false,
          code: 'AI_NOT_CONFIGURED',
          message:
            'No AI provider key is configured on the server yet. Manual resume creation, templates, and exports remain fully available.',
        },
      };
    }

    return {
      status: 502,
      payload: {
        ok: false,
        code: 'AI_FAILED',
        message:
          'All configured AI providers are temporarily unavailable. Your draft is safe — continue editing manually or retry shortly.',
      },
    };
  }
}

export async function getQuotaStatus(
  authHeader: string | undefined,
  _guestId: string | undefined,
  ip: string | undefined
): Promise<{
  used: number;
  limit: number;
  monthlyUsed: number;
  monthlyLimit: number;
  creditsBalance: number;
  plan: 'guest' | 'free' | 'pro';
}> {
  const caller = await resolveCaller(authHeader, ip || 'guest');
  const quotas = platformStore.config.quotas;

  if (!caller.isAuthenticated || !caller.userRec || !caller.uid) {
    const gUsage = getGuestUsage(caller.callerKey);
    return {
      used: gUsage.count,
      limit: quotas.guestDailyLimit,
      monthlyUsed: gUsage.count,
      monthlyLimit: quotas.guestDailyLimit,
      creditsBalance: 0,
      plan: 'guest',
    };
  }

  const isPro = caller.userRec.plan === 'pro';
  const wallet = platformStore.getWallet(caller.uid);
  return {
    used: caller.userRec.aiUsedToday,
    limit: isPro ? quotas.proDailyLimit : quotas.freeDailyLimit,
    monthlyUsed: caller.userRec.aiUsedMonth,
    monthlyLimit: isPro ? quotas.proMonthlyLimit : quotas.freeMonthlyLimit,
    creditsBalance: wallet.balance,
    plan: caller.userRec.plan,
  };
}
