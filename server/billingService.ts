import crypto from 'node:crypto';
import {
  getProPriceForCurrency,
  normalizeCurrencyCode,
} from '../src/shared/pricingCurrencies.ts';
import { platformStore, type PaymentRecord, type PricingPack } from './platformStore.ts';
import { structuredLog } from './security.ts';

function getRazorpayCredentials(): {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  isLive: boolean;
  configured: boolean;
} {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';
  const isLive = keyId.startsWith('rzp_live_') && platformStore.config.featureFlags.livePaymentsEnabled;
  return {
    keyId,
    keySecret,
    webhookSecret,
    isLive,
    configured: Boolean(keyId && keySecret),
  };
}

export function computeRazorpayOrderSignature(orderId: string, paymentId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  providedSignature: string,
  secretOverride?: string
): boolean {
  const secret = secretOverride || getRazorpayCredentials().keySecret;
  if (!secret || !orderId || !paymentId || !providedSignature) return false;
  const expected = computeRazorpayOrderSignature(orderId, paymentId, secret);
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(providedSignature.trim(), 'hex');
    return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  providedSignature: string | undefined,
  secretOverride?: string
): boolean {
  const secret = secretOverride || getRazorpayCredentials().webhookSecret;
  if (!secret || !providedSignature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(providedSignature.trim(), 'hex');
    return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function grantPackEntitlements(params: {
  uid: string;
  email: string;
  pack: PricingPack;
  idempotencyKey: string;
  sourceLabel: string;
}): Promise<{ creditsAdded: number; plan: 'free' | 'pro'; adFree: boolean; balance: number }> {
  const user = platformStore.touchUser(params.uid, params.email);
  let creditsAdded = 0;

  if (params.pack.creditsGranted > 0) {
    const res = await platformStore.adjustCreditsAtomic({
      uid: params.uid,
      delta: params.pack.creditsGranted,
      reason: `Purchase: ${params.pack.name} (${params.sourceLabel})`,
      idempotencyKey: params.idempotencyKey,
      actor: 'billing_service',
    });
    if (res.ok && !res.duplicate) {
      creditsAdded = params.pack.creditsGranted;
    }
  }

  if (params.pack.type === 'subscription') {
    user.plan = 'pro';
    user.adFree = true;
  }

  const wallet = platformStore.getWallet(params.uid);
  return {
    creditsAdded,
    plan: user.plan,
    adFree: user.adFree,
    balance: wallet.balance,
  };
}

export async function createRazorpayOrder(params: {
  uid: string;
  email: string;
  packId: string;
  currency?: string;
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  if (
    !platformStore.config.featureFlags.paymentsTestModeEnabled &&
    !platformStore.config.featureFlags.livePaymentsEnabled
  ) {
    return {
      status: 503,
      payload: {
        ok: false,
        code: 'PAYMENTS_DISABLED',
        message: 'Payments are currently disabled by the administrator.',
      },
    };
  }

  const pack = platformStore.config.pricingPacks.find((p) => p.id === params.packId && p.active);
  if (!pack) {
    return {
      status: 400,
      payload: { ok: false, code: 'INVALID_PACK', message: 'Selected plan or credit pack is unavailable.' },
    };
  }

  const creds = getRazorpayCredentials();
  if (creds.keyId.startsWith('rzp_live_') && !platformStore.config.featureFlags.livePaymentsEnabled) {
    return {
      status: 403,
      payload: {
        ok: false,
        code: 'LIVE_PAYMENTS_LOCKED',
        message: 'Live Razorpay keys detected while live payments are disabled in Admin settings.',
      },
    };
  }

  // Server-authoritative multi-currency pricing: validate requested currency & derive price server-side
  const requestedCurrency = normalizeCurrencyCode(params.currency) || 'INR';
  const priced = getProPriceForCurrency(requestedCurrency, pack.priceInr);
  const amountMinor = priced.minorUnits;
  const receipt = `rc_${params.uid.slice(0, 10)}_${Date.now()}`;

  let orderId: string;
  let mode: 'razorpay_test' | 'razorpay_live' = creds.isLive ? 'razorpay_live' : 'razorpay_test';

  if (creds.configured) {
    try {
      const auth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${auth}`,
        },
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          amount: amountMinor,
          currency: priced.currency,
          receipt,
          notes: { uid: params.uid, packId: pack.id, currency: priced.currency },
        }),
      });
      if (!res.ok) {
        throw new Error(`RAZORPAY_HTTP_${res.status}`);
      }
      const orderJson = (await res.json()) as { id?: string };
      if (!orderJson.id) throw new Error('RAZORPAY_INVALID_ORDER');
      orderId = orderJson.id;
    } catch (err) {
      platformStore.recordError('billing', 'RAZORPAY_ORDER_FAILED', err instanceof Error ? err.message : 'Order failed');
      return {
        status: 502,
        payload: {
          ok: false,
          code: 'ORDER_CREATION_FAILED',
          message: 'Could not create Razorpay order right now. Please try again.',
        },
      };
    }
  } else {
    // Explicit sandbox simulation order when Razorpay test credentials are not set yet
    orderId = `order_sandbox_${crypto.randomBytes(6).toString('hex')}`;
    mode = 'razorpay_test';
  }

  const record: PaymentRecord = {
    id: `payrec_${crypto.randomUUID().slice(0, 10)}`,
    orderId,
    provider: mode,
    uid: params.uid,
    email: params.email,
    packId: pack.id,
    amountInr: pack.priceInr,
    amountMinor,
    amountDisplay: priced.amount,
    currency: priced.currency,
    status: 'created',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  platformStore.payments.set(orderId, record);
  platformStore.schedulePersistRuntimeState();

  return {
    status: 200,
    payload: {
      ok: true,
      mode: creds.configured ? (creds.isLive ? 'live' : 'test') : 'sandbox_unconfigured',
      keyId: creds.configured ? creds.keyId : null,
      order: {
        id: orderId,
        amount: amountMinor,
        displayAmount: priced.formatted,
        currency: priced.currency,
        packId: pack.id,
        packName: pack.name,
      },
    },
  };
}

export async function verifyAndFulfillRazorpayPayment(params: {
  uid: string;
  email: string;
  orderId: string;
  paymentId: string;
  signature: string;
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  const existing = platformStore.payments.get(params.orderId);
  if (!existing || existing.uid !== params.uid) {
    return {
      status: 404,
      payload: { ok: false, code: 'ORDER_NOT_FOUND', message: 'Order was not found for this account.' },
    };
  }

  if (existing.status === 'verified') {
    const wallet = platformStore.getWallet(params.uid);
    const user = platformStore.touchUser(params.uid, params.email);
    return {
      status: 200,
      payload: {
        ok: true,
        alreadyVerified: true,
        entitlements: { plan: user.plan, adFree: user.adFree, balance: wallet.balance },
      },
    };
  }

  const creds = getRazorpayCredentials();
  if (!creds.configured) {
    return {
      status: 400,
      payload: {
        ok: false,
        code: 'RAZORPAY_NOT_CONFIGURED',
        message:
          'Razorpay test credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) must be configured on the server before payment signatures can be verified.',
      },
    };
  }
  if (params.orderId.startsWith('order_sandbox_')) {
    return {
      status: 400,
      payload: {
        ok: false,
        code: 'SANDBOX_ORDER_REJECTED',
        message: 'Sandbox orders cannot be verified with live or configured Razorpay credentials.',
      },
    };
  }

  const valid = verifyRazorpaySignature(params.orderId, params.paymentId, params.signature);
  if (!valid) {
    existing.status = 'failed';
    existing.updatedAt = Date.now();
    platformStore.recordError('billing', 'INVALID_PAYMENT_SIGNATURE', `Rejected invalid signature for ${params.orderId}`);
    return {
      status: 400,
      payload: {
        ok: false,
        code: 'INVALID_SIGNATURE',
        message: 'Payment signature verification failed.',
      },
    };
  }

  const pack = platformStore.config.pricingPacks.find((p) => p.id === existing.packId);
  if (!pack) {
    return {
      status: 400,
      payload: { ok: false, code: 'INVALID_PACK', message: 'Associated plan pack no longer exists.' },
    };
  }

  existing.status = 'verified';
  existing.paymentId = params.paymentId;
  existing.updatedAt = Date.now();
  platformStore.schedulePersistRuntimeState(true);

  const entitlements = await grantPackEntitlements({
    uid: params.uid,
    email: params.email,
    pack,
    idempotencyKey: `rzp_${params.orderId}_${params.paymentId}`,
    sourceLabel: existing.provider,
  });

  structuredLog('info', 'payment_verified', { orderId: params.orderId, packId: pack.id });

  return {
    status: 200,
    payload: {
      ok: true,
      entitlements,
    },
  };
}

export async function handleRazorpayWebhook(params: {
  rawBody: string;
  signature: string | undefined;
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  if (!verifyRazorpayWebhookSignature(params.rawBody, params.signature)) {
    return {
      status: 401,
      payload: { ok: false, code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Invalid webhook signature.' },
    };
  }

  try {
    const event = JSON.parse(params.rawBody) as {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            status?: string;
          };
        };
      };
    };

    const paymentEntity = event.payload?.payment?.entity;
    if (event.event === 'payment.captured' && paymentEntity?.order_id && paymentEntity?.id) {
      const record = platformStore.payments.get(paymentEntity.order_id);
      if (record && record.status !== 'verified') {
        const pack = platformStore.config.pricingPacks.find((p) => p.id === record.packId);
        if (pack) {
          record.status = 'verified';
          record.paymentId = paymentEntity.id;
          record.updatedAt = Date.now();
          await grantPackEntitlements({
            uid: record.uid,
            email: record.email,
            pack,
            idempotencyKey: `rzp_wh_${record.orderId}_${paymentEntity.id}`,
            sourceLabel: 'razorpay_webhook',
          });
        }
      }
    }

    if (event.event === 'refund.processed' && paymentEntity?.order_id) {
      const record = platformStore.payments.get(paymentEntity.order_id);
      if (record && record.status !== 'refunded') {
        const wasVerified = record.status === 'verified';
        record.status = 'refunded';
        record.updatedAt = Date.now();
        if (wasVerified) {
          const pack = platformStore.config.pricingPacks.find((p) => p.id === record.packId);
          if (pack && pack.creditsGranted > 0) {
            const wallet = platformStore.getWallet(record.uid);
            const clawback = Math.min(wallet.balance, pack.creditsGranted);
            if (clawback > 0) {
              await platformStore.adjustCreditsAtomic({
                uid: record.uid,
                delta: -clawback,
                reason: `Refund reversal: ${pack.name}`,
                idempotencyKey: `rzp_refund_${record.orderId}_${paymentEntity.id || 'wh'}`,
                actor: 'razorpay_webhook',
              });
            }
          }
          if (pack?.type === 'subscription') {
            const hasOtherActiveSub = Array.from(platformStore.payments.values()).some((p) => {
              if (p.orderId === record.orderId || p.uid !== record.uid || p.status !== 'verified') {
                return false;
              }
              const otherPack = platformStore.config.pricingPacks.find((pk) => pk.id === p.packId);
              return otherPack?.type === 'subscription';
            });
            if (!hasOtherActiveSub) {
              const user = platformStore.touchUser(record.uid, record.email);
              user.plan = 'free';
              user.adFree = false;
            }
          }
          platformStore.recordAudit(
            'razorpay_webhook',
            'PAYMENT_REFUND_REVOKED',
            record.orderId,
            `Revoked entitlements for pack=${record.packId}`,
            ''
          );
        }
      }
    }

    platformStore.schedulePersistRuntimeState(true);
    return { status: 200, payload: { ok: true, received: event.event || 'unknown' } };
  } catch {
    return { status: 400, payload: { ok: false, code: 'INVALID_WEBHOOK_BODY', message: 'Malformed webhook payload.' } };
  }
}

/**
 * Google Play Billing backend receipt verification endpoint contract for the
 * future Native Android (Kotlin + Jetpack Compose) app.
 */
export async function verifyGooglePlayReceipt(params: {
  uid: string;
  productId: string;
  purchaseToken: string;
  packageName: string;
}): Promise<{ status: number; payload: Record<string, unknown> }> {
  if (!platformStore.config.featureFlags.googlePlayBillingEnabled) {
    return {
      status: 503,
      payload: {
        ok: false,
        code: 'PLAY_BILLING_DISABLED',
        message: 'Google Play Billing is not enabled yet in Admin settings.',
      },
    };
  }
  if (!process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?.trim()) {
    return {
      status: 503,
      payload: {
        ok: false,
        code: 'PLAY_BILLING_NOT_CONFIGURED',
        message: 'Configure GOOGLE_PLAY_SERVICE_ACCOUNT_JSON on the server to verify Android Play receipts.',
      },
    };
  }
  if (!params.productId || !params.purchaseToken || !params.packageName) {
    return {
      status: 400,
      payload: { ok: false, code: 'INVALID_RECEIPT', message: 'Missing productId, purchaseToken, or packageName.' },
    };
  }
  return {
    status: 501,
    payload: {
      ok: false,
      code: 'PLAY_API_EXCHANGE_PENDING',
      message: 'Connect Google Play Developer API OAuth exchange once Android Play Console package is published.',
    },
  };
}
