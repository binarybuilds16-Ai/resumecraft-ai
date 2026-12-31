import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { adminRouter } from './server/adminRoutes.ts';
import { getQuotaStatus, handleAiAction } from './server/aiGateway.ts';
import {
  createRazorpayOrder,
  handleRazorpayWebhook,
  verifyAndFulfillRazorpayPayment,
  verifyGooglePlayReceipt,
} from './server/billingService.ts';
import { platformStore } from './server/platformStore.ts';
import { fetchGithubClaims, fetchOrcidClaims } from './server/profileImporters.ts';
import {
  applySecurityHeaders,
  checkRateLimit,
  getTrustedClientIp,
  hashIdentifier,
  isOriginAllowed,
  isAdminUser,
  structuredLog,
  verifyBearerAuth,
  verifyTurnstileToken,
} from './server/security.ts';
import {
  countryFromAcceptLanguage,
  currencyForCountry,
  normalizeCountryCode,
} from './src/shared/pricingCurrencies.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const telemetryEventSchema = z.object({
  event: z.enum(['resume_created', 'resume_exported', 'client_error']),
  format: z.enum(['pdf', 'docx', 'txt', 'html', 'json']).optional(),

});

const feedbackCreateSchema = z.object({
  category: z.enum(['bug', 'feature', 'billing', 'general']),
  subject: z.string().trim().min(3).max(140),
  message: z.string().trim().min(5).max(2000),
  contactEmail: z.string().trim().email().max(254).optional(),
});

const asyncHandler =
  (
    fn: (req: express.Request, res: express.Response, next: express.NextFunction) => Promise<void>
  ): express.RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export function createApiApp() {
  const app = express();

  app.disable('x-powered-by');
  const rawTrustProxy = (process.env.TRUST_PROXY || 'loopback').trim();
  const trustProxySetting: boolean | number | string =
    rawTrustProxy === 'true'
      ? true
      : rawTrustProxy === 'false'
        ? false
        : /^\d+$/.test(rawTrustProxy)
          ? Number(rawTrustProxy)
          : rawTrustProxy;
  app.set('trust proxy', trustProxySetting);

  // Global security headers + telemetry counter + strict Origin allowlist on API routes
  app.use((req, res, next) => {
    const isApi = req.path.startsWith('/api/');
    applySecurityHeaders(res, isApi);
    if (isApi) {
      platformStore.telemetry.totalApiRequests += 1;
      const origin = req.header('origin');
      if (origin && !isOriginAllowed(origin, req.header('host'))) {
        res.status(403).json({
          ok: false,
          code: 'ORIGIN_NOT_ALLOWED',
          message: 'Cross-origin request rejected by security policy.',
        });
        return;
      }
      if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Admin-Session, X-Turnstile-Token');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Bound writes before parsing request bodies. Webhooks have separate controls.
  app.use('/api', (req, res, next) => {
    if (['GET', 'HEAD'].includes(req.method) || req.path === '/v1/billing/razorpay/webhook') return next();
    const limit = checkRateLimit('api-write', hashIdentifier(getTrustedClientIp(req)), 300, 60_000);
    if (limit.allowed) return next();
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ ok: false, code: 'RATE_LIMITED' });
  });

  // Raw body capture for Razorpay webhook HMAC verification
  app.post(
    '/api/v1/billing/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    asyncHandler(async (req, res) => {
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
      const outcome = await handleRazorpayWebhook({
        rawBody,
        signature: req.header('x-razorpay-signature'),
      });
      res.status(outcome.status).json(outcome.payload);
    })
  );

  // Bounded JSON parsing
  app.use((req, res, next) => {
    if (req.path === '/api/ai' || req.path === '/api/v1/ai') {
      express.json({ limit: '6mb' })(req, res, next);
      return;
    }
    express.json({ limit: '512kb' })(req, res, next);
  });

  // Handle malformed JSON bodies without leaking internal parser stacks
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && typeof err === 'object' && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ ok: false, code: 'INVALID_JSON', message: 'Malformed JSON request body.' });
      return;
    }
    next(err);
  });

  // -------------------------------------------------------------------------
  // Health & Versioned Public Metadata (/api/v1/meta/config for Web + Android)
  // -------------------------------------------------------------------------
  const healthHandler = (_req: express.Request, res: express.Response) => {
    res.json({
      ok: true,
      service: 'resumecraft-api',
      apiVersion: 'v1',
      maintenance: platformStore.config.maintenance.enabled,
    });
  };
  app.get('/api/health', healthHandler);
  app.get('/api/v1/health', healthHandler);

  app.get('/api/v1/me/access', asyncHandler(async (req, res) => {
    const user = await verifyBearerAuth(req.header('authorization'));
    if (!user?.emailVerified) {
      res.status(401).json({ ok: false });
      return;
    }
    res.json({ admin: isAdminUser(user) });
  }));

  app.get('/api/v1/meta/config', (req, res) => {
    const cdnCountry =
      normalizeCountryCode(req.header('cf-ipcountry')) ||
      normalizeCountryCode(req.header('x-vercel-ip-country')) ||
      normalizeCountryCode(req.header('cloudfront-viewer-country')) ||
      normalizeCountryCode(req.header('x-appengine-country'));
    const langCountry = cdnCountry ? null : countryFromAcceptLanguage(req.header('accept-language'));
    const countryCode = cdnCountry || langCountry;
    const source: 'cdn_header' | 'accept_language' | 'default' = cdnCountry
      ? 'cdn_header'
      : langCountry
        ? 'accept_language'
        : 'default';
    const detectedGeo = {
      countryCode,
      currency: currencyForCountry(countryCode),
      source,
    };
    res.setHeader('Cache-Control', 'private, max-age=30');
    res.setHeader('Vary', 'Origin, CF-IPCountry, Accept-Language');
    res.json({ ok: true, config: platformStore.getPublicMetaConfig(detectedGeo) });
  });

  // -------------------------------------------------------------------------
  // AI Gateway Endpoints (/api/v1/ai + backward-compatible /api/ai)
  // -------------------------------------------------------------------------
  const quotaHandler = asyncHandler(async (req, res) => {
    const guestId = typeof req.query.guestId === 'string' ? req.query.guestId : undefined;
    const ip = getTrustedClientIp(req);
    const quota = await getQuotaStatus(req.header('authorization'), guestId, ip);
    res.json({
      ok: true,
      usage: { used: quota.used, limit: quota.limit },
      monthly: { used: quota.monthlyUsed, limit: quota.monthlyLimit },
      creditsBalance: quota.creditsBalance,
      plan: quota.plan,
    });
  });
  app.get('/api/ai/quota', quotaHandler);
  app.get('/api/v1/ai/quota', quotaHandler);

  const aiActionHandler = asyncHandler(async (req, res) => {
    const ip = getTrustedClientIp(req);
    const authHeader = req.header('authorization');
    const verifiedUser = authHeader ? await verifyBearerAuth(authHeader) : null;
    if (platformStore.config.featureFlags.turnstileRequired && !verifiedUser?.emailVerified) {
      const turnstile = await verifyTurnstileToken(req.header('x-turnstile-token'), ip);
      if (!turnstile.ok) {
        res.status(403).json({ ok: false, code: 'TURNSTILE_FAILED', message: turnstile.error });
        return;
      }
    }
    const outcome = await handleAiAction({
      body: req.body,
      authHeader,
      ip,
      verifiedUser,
    });
    res.status(outcome.status).json(outcome.payload);
  });
  app.post('/api/ai', aiActionHandler);
  app.post('/api/v1/ai', aiActionHandler);

  // -------------------------------------------------------------------------
  // External Public Profile Importers (GitHub + ORCID)
  // -------------------------------------------------------------------------
  const githubHandler = asyncHandler(async (req, res) => {
    const ip = getTrustedClientIp(req);
    const rl = checkRateLimit('import-github', hashIdentifier(ip), 12, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        message: `Too many import attempts. Please wait ${rl.retryAfterSec}s and try again.`,
      });
      return;
    }
    const outcome = await fetchGithubClaims(req.body?.username);
    res.status(outcome.status).json(outcome.payload);
  });
  app.post('/api/import/github', githubHandler);
  app.post('/api/v1/import/github', githubHandler);

  const orcidHandler = asyncHandler(async (req, res) => {
    const ip = getTrustedClientIp(req);
    const rl = checkRateLimit('import-orcid', hashIdentifier(ip), 12, 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        message: `Too many import attempts. Please wait ${rl.retryAfterSec}s and try again.`,
      });
      return;
    }
    const outcome = await fetchOrcidClaims(req.body?.orcidId);
    res.status(outcome.status).json(outcome.payload);
  });
  app.post('/api/import/orcid', orcidHandler);
  app.post('/api/v1/import/orcid', orcidHandler);

  // -------------------------------------------------------------------------
  // AI Credit Wallet & Unified Monetization (/api/v1/wallet, /api/v1/billing/*)
  // -------------------------------------------------------------------------
  app.get(
    '/api/v1/wallet',
    asyncHandler(async (req, res) => {
      const user = await verifyBearerAuth(req.header('authorization'));
      if (!user || !user.emailVerified) {
        res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required.' });
        return;
      }
      const userRec = platformStore.touchUser(user.uid, user.email);
      const wallet = platformStore.getWallet(user.uid);
      res.json({
        ok: true,
        plan: userRec.plan,
        adFree: userRec.adFree,
        wallet: {
          balance: wallet.balance,
          lifetimePurchased: wallet.lifetimePurchased,
          lifetimeSpent: wallet.lifetimeSpent,
          ledger: wallet.ledger.slice(0, 30),
        },
      });
    })
  );

  app.post(
    '/api/v1/billing/razorpay/order',
    asyncHandler(async (req, res) => {
    const user = await verifyBearerAuth(req.header('authorization'));
    if (!user || !user.emailVerified) {
      res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required.' });
      return;
    }
    const rl = checkRateLimit('billing-order', user.uid, 10, 60_000);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, code: 'RATE_LIMITED', message: `Wait ${rl.retryAfterSec}s.` });
      return;
    }
    const packId = typeof req.body?.packId === 'string' ? req.body.packId : '';
    const currency = typeof req.body?.currency === 'string' ? req.body.currency : undefined;
    const outcome = await createRazorpayOrder({ uid: user.uid, email: user.email, packId, currency });
    res.status(outcome.status).json(outcome.payload);
  }));

  app.post(
    '/api/v1/billing/razorpay/verify',
    asyncHandler(async (req, res) => {
      const user = await verifyBearerAuth(req.header('authorization'));
      if (!user || !user.emailVerified) {
        res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required.' });
        return;
      }
      const rl = checkRateLimit('billing-verify', user.uid, 15, 60_000);
      if (!rl.allowed) {
        res.status(429).json({ ok: false, code: 'RATE_LIMITED', message: `Wait ${rl.retryAfterSec}s.` });
        return;
      }
      const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId : '';
      const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId : '';
      const signature = typeof req.body?.signature === 'string' ? req.body.signature : '';
      const outcome = await verifyAndFulfillRazorpayPayment({
        uid: user.uid,
        email: user.email,
        orderId,
        paymentId,
        signature,
      });
      res.status(outcome.status).json(outcome.payload);
    })
  );

  app.post(
    '/api/v1/billing/restore',
    asyncHandler(async (req, res) => {
      const user = await verifyBearerAuth(req.header('authorization'));
      if (!user || !user.emailVerified) {
        res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required.' });
        return;
      }
      const rl = checkRateLimit('billing-restore', user.uid, 10, 60_000);
      if (!rl.allowed) {
        res.status(429).json({ ok: false, code: 'RATE_LIMITED', message: `Wait ${rl.retryAfterSec}s.` });
        return;
      }
      const userRec = platformStore.touchUser(user.uid, user.email);
      const wallet = platformStore.getWallet(user.uid);
      const userPayments = Array.from(platformStore.payments.values()).filter(
        (p) => p.uid === user.uid && p.status === 'verified'
      );
      res.json({
        ok: true,
        restoredCount: userPayments.length,
        entitlements: {
          plan: userRec.plan,
          adFree: userRec.adFree,
          balance: wallet.balance,
        },
      });
    })
  );

  app.post(
    '/api/v1/billing/google-play/verify',
    asyncHandler(async (req, res) => {
      const user = await verifyBearerAuth(req.header('authorization'));
      if (!user || !user.emailVerified) {
        res.status(401).json({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required.' });
        return;
      }
      const rl = checkRateLimit('billing-play-verify', user.uid, 10, 60_000);
      if (!rl.allowed) {
        res.status(429).json({ ok: false, code: 'RATE_LIMITED', message: `Wait ${rl.retryAfterSec}s.` });
        return;
      }
      const outcome = await verifyGooglePlayReceipt({
        uid: user.uid,
        productId: typeof req.body?.productId === 'string' ? req.body.productId : '',
        purchaseToken: typeof req.body?.purchaseToken === 'string' ? req.body.purchaseToken : '',
        packageName: typeof req.body?.packageName === 'string' ? req.body.packageName : '',
      });
      res.status(outcome.status).json(outcome.payload);
    })
  );

  // -------------------------------------------------------------------------
  // Privacy-Safe Telemetry & User Feedback / Support Tickets
  // -------------------------------------------------------------------------
  app.post('/api/v1/telemetry/event', (req, res) => {
    const ip = getTrustedClientIp(req);
    const rl = checkRateLimit('telemetry', hashIdentifier(ip), 60, 60_000);
    if (!rl.allowed) {
      res.status(204).end();
      return;
    }
    const parsed = telemetryEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ ok: false, code: 'INVALID_EVENT' });
      return;
    }
    const ev = parsed.data;
    if (ev.event === 'resume_created') {
      platformStore.telemetry.resumeCreates += 1;
      platformStore.schedulePersistRuntimeState();
    } else if (ev.event === 'resume_exported' && ev.format) {
      platformStore.telemetry.resumeExports[ev.format] =
        (platformStore.telemetry.resumeExports[ev.format] || 0) + 1;
      platformStore.schedulePersistRuntimeState();
    } else if (ev.event === 'client_error') {
      platformStore.recordError('client', 'CLIENT_ERR', 'Client runtime error');
    }
    res.json({ ok: true });
  });

  app.post(
    '/api/v1/feedback',
    asyncHandler(async (req, res) => {
      const ip = getTrustedClientIp(req);
      const rl = checkRateLimit('feedback', hashIdentifier(ip), 5, 60_000);
      if (!rl.allowed) {
        res.status(429).json({
          ok: false,
          code: 'RATE_LIMITED',
          message: `Please wait ${rl.retryAfterSec}s before sending another message.`,
        });
        return;
      }
      const parsed = feedbackCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Please enter a valid subject and message.' });
        return;
      }
      const user = await verifyBearerAuth(req.header('authorization'));
      const senderEmail = user?.email || parsed.data.contactEmail || 'guest@local';
      const ticket = await platformStore.addFeedback({
        uid: user?.uid || `guest_${hashIdentifier(ip).slice(0, 8)}`,
        email: senderEmail,
        category: parsed.data.category,
        subject: parsed.data.subject,
        message: parsed.data.message,
      });
      if (!ticket) {
        res.status(503).json({ ok: false, message: 'Request not saved. Please try again later. Account deletion is also available in Settings.' });
        return;
      }
      res.status(201).json({ ok: true, ticketId: ticket.id });
    })
  );

  // -------------------------------------------------------------------------
  // Server-Authorized Admin Control Plane (/api/v1/admin/*)
  // -------------------------------------------------------------------------
  app.use('/api/v1/admin', adminRouter);

  // Return JSON 404 for unknown API routes (covers both local server and Vercel serverless api/index.ts)
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'API endpoint not found.' });
  });

  // Safe API fallback error handler (prevents socket hangs or stack trace leaks)
  app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status =
      err && typeof err === 'object' && 'status' in err && typeof (err as { status?: number }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    if (status === 413) {
      res.status(413).json({ ok: false, code: 'PAYLOAD_TOO_LARGE', message: 'Request payload exceeds size limit.' });
      return;
    }
    const msg = 'Unexpected server error';
    platformStore.recordError('server', 'UNHANDLED_ROUTE_ERROR', msg);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', message: 'Internal server error.' });
    }
  });

  return app;
}

async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT || '3000');

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : true,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.all('/api/*', (_req, res) => {
      res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'API endpoint not found.' });
    });
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    structuredLog('info', 'server_started', { port: PORT, env: process.env.NODE_ENV || 'development' });
  });
}

if (process.env.RESUMCRAFT_NO_LISTEN !== '1' && process.env.VERCEL !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
