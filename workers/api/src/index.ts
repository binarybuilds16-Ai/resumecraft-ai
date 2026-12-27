/**
 * ResumeCraft AI — Production Cloudflare Workers Edge API (/api/v1/*)
 * Shared by: Web App (Cloudflare Pages) + Native Android App (Kotlin / Jetpack Compose)
 * Zero-cost Free Tier: 100,000 requests/day + 10,000 Workers AI Neurons/day.
 */

export interface Env {
  APP_ENV: string;
  API_VERSION: string;
  ADMIN_EMAILS: string;
  ALLOWED_ORIGINS?: string;
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_JWT_SECRET?: string;
  FIREBASE_PROJECT_ID?: string;
  TURNSTILE_SECRET_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  AI?: { run: (model: string, input: Record<string, unknown>) => Promise<{ response?: string }> };
}

const edgeRateBuckets = new Map<string, { count: number; resetAt: number }>();

async function fetchWithTimeout(
  url: string,
  init: RequestInit | undefined,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...(init || {}), signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function checkEdgeRateLimit(scope: string, ip: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const key = `${scope}:${ip}`;
  if (edgeRateBuckets.size > 5000) {
    for (const [k, v] of edgeRateBuckets.entries()) {
      if (v.resetAt <= now) edgeRateBuckets.delete(k);
    }
  }
  const existing = edgeRateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    edgeRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) return false;
  existing.count += 1;
  return true;
}

function sanitizePromptInput(raw: string): string {
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/<\/?user_content>/gi, '[user_content]')
    .replace(/<\/?system_instructions?>/gi, '[system]')
    .trim();
}

function base64UrlToUint8Array(b64u: string): Uint8Array<ArrayBuffer> {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64u.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifyEdgeBearerToken(
  authHeader: string | null,
  env: Env
): Promise<{ uid: string; email: string } | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3 || token.length > 8192) return null;

  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[0]))) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[1]))) as {
      sub?: string;
      email?: string;
      exp?: number;
      aud?: string;
      iss?: string;
      email_verified?: boolean;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.sub || typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      return null;
    }

    // 1. Supabase HS256 verification
    if (header.alg === 'HS256' && env.SUPABASE_JWT_SECRET && env.SUPABASE_JWT_SECRET.length >= 32) {
      const fullPayload = payload as typeof payload & {
        role?: string;
        iat?: number;
        nbf?: number;
        email_confirmed_at?: string;
      };
      const expectedIss = env.SUPABASE_URL ? `${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1` : null;
      const emailVerified =
        fullPayload.email_verified === true ||
        (typeof fullPayload.email_confirmed_at === 'string' && fullPayload.email_confirmed_at.length > 0);
      if (
        fullPayload.aud !== 'authenticated' ||
        (fullPayload.role !== undefined && fullPayload.role !== 'authenticated') ||
        (typeof fullPayload.iat === 'number' && fullPayload.iat > nowSec + 300) ||
        (typeof fullPayload.nbf === 'number' && fullPayload.nbf > nowSec + 300) ||
        (expectedIss && fullPayload.iss !== expectedIss) ||
        !emailVerified
      ) {
        return null;
      }
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(env.SUPABASE_JWT_SECRET),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['verify']
      );
      const valid = await crypto.subtle.verify(
        'HMAC',
        key,
        base64UrlToUint8Array(parts[2]),
        new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
      );
      if (!valid) return null;
      return { uid: payload.sub, email: (payload.email || '').toLowerCase() };
    }

    // 2. Firebase RS256 verification via Google public JWKs
    if (header.alg === 'RS256' && header.kid && env.FIREBASE_PROJECT_ID) {
      if (
        payload.aud !== env.FIREBASE_PROJECT_ID ||
        payload.iss !== `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}` ||
        payload.email_verified !== true
      ) {
        return null;
      }
      const jwkRes = await fetchWithTimeout(
        'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
        undefined,
        6000
      );
      if (!jwkRes.ok) return null;
      const jwks = (await jwkRes.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
      const jwk = jwks.keys?.find((k) => k.kid === header.kid);
      if (!jwk) return null;
      const pubKey = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify']
      );
      const valid = await crypto.subtle.verify(
        'RSASSA-PKCS1-v1_5',
        pubKey,
        base64UrlToUint8Array(parts[2]),
        new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
      );
      if (!valid) return null;
      return { uid: payload.sub, email: (payload.email || '').toLowerCase() };
    }
  } catch {
    return null;
  }
  return null;
}

function jsonResponse(data: unknown, status = 200, origin?: string): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, private, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
    headers['Access-Control-Allow-Headers'] =
      'Authorization, Content-Type, X-Admin-Session, X-Turnstile-Token';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, PATCH, OPTIONS';
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function isOriginAllowed(origin: string | null, env: Env): boolean {
  if (!origin) return true;
  try {
    const u = new URL(origin);
    const isProd = env.APP_ENV === 'production';
    if (isProd && u.protocol !== 'https:') return false;
    if (!isProd && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) {
      return true;
    }
    const allowed = (env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return allowed.includes(u.origin);
  } catch {
    return false;
  }
}

async function verifyHmacSha256Hex(payload: string, providedHex: string, secret: string): Promise<boolean> {
  if (!secret || !providedHex) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  if (expectedHex.length !== providedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < expectedHex.length; i++) {
    diff |= expectedHex.charCodeAt(i) ^ providedHex.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyTurnstile(token: string | null, ip: string | null, env: Env): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  const form = new URLSearchParams({
    secret: env.TURNSTILE_SECRET_KEY,
    response: token,
  });
  if (ip) form.set('remoteip', ip);
  try {
    const res = await fetchWithTimeout(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      {
        method: 'POST',
        body: form,
      },
      6000
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced?.[1]) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        // continue
      }
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('INVALID_JSON_RESPONSE');
  }
}

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function isUuid(val: string | undefined | null): boolean {
  return Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
}

function formatYearMonth(year?: string | null, month?: string | null): string {
  if (!year) return '';
  if (!month) return year;
  const idx = Number(month) - 1;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return idx >= 0 && idx < 12 ? `${months[idx]} ${year}` : year;
}

function buildOrcidRange(
  start?: { year?: { value?: string } | null; month?: { value?: string } | null } | null,
  end?: { year?: { value?: string } | null; month?: { value?: string } | null } | null
): string {
  const s = formatYearMonth(start?.year?.value, start?.month?.value);
  const e = formatYearMonth(end?.year?.value, end?.month?.value);
  if (s && e) return `${s} – ${e}`;
  if (s) return `${s} – Present`;
  return e;
}

async function supabaseRestFetch(
  env: Env,
  path: string,
  init: { method?: string; body?: unknown; prefer?: string } = {}
): Promise<Response | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const base = env.SUPABASE_URL.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    'Content-Type': 'application/json',
  };
  if (init.prefer) headers.Prefer = init.prefer;
  return fetchWithTimeout(
    `${base}/rest/v1${path}`,
    {
      method: init.method || 'GET',
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      redirect: 'error',
    },
    6000
  );
}

async function syncFeedbackToSupabase(
  env: Env,
  row: { id: string; uid: string; email: string; category: string; subject: string; message: string }
): Promise<boolean> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return false;
  try {
    const base = env.SUPABASE_URL.replace(/\/+$/, '');
    const res = await fetchWithTimeout(
      `${base}/rest/v1/feedback_tickets`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          id: row.id,
          user_id: isUuid(row.uid) ? row.uid : null,
          email: row.email,
          category: row.category,
          subject: row.subject,
          message: row.message,
          status: 'open',
        }),
        redirect: 'error',
      },
      5000
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function callMultiProviderAi(
  env: Env,
  prompt: string,
  systemInstruction: string
): Promise<{ provider: string; text: string }> {
  // 1. Primary: Google Gemini
  if (env.GEMINI_API_KEY) {
    try {
      const res = await fetchWithTimeout(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        },
        16000
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const out = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (out) return { provider: 'gemini', text: out };
      }
    } catch {
      // Fall through to next provider
    }
  }

  // 2. Fallback: Groq
  if (env.GROQ_API_KEY) {
    try {
      const res = await fetchWithTimeout(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: prompt },
            ],
          }),
        },
        14000
      );
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const out = json.choices?.[0]?.message?.content;
        if (out) return { provider: 'groq', text: out };
      }
    } catch {
      // Fall through
    }
  }

  // 3. Fallback: OpenRouter
  if (env.OPENROUTER_API_KEY) {
    try {
      const res = await fetchWithTimeout(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
          },
          body: JSON.stringify({
            model: 'meta-llama/llama-3.3-70b-instruct:free',
            messages: [
              { role: 'system', content: `${systemInstruction} Return strict JSON only.` },
              { role: 'user', content: prompt },
            ],
          }),
        },
        14000
      );
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const out = json.choices?.[0]?.message?.content;
        if (out) return { provider: 'openrouter', text: out };
      }
    } catch {
      // Fall through
    }
  }

  // 4. Fallback: Cloudflare Workers AI (Zero-egress binding)
  if (env.AI) {
    const out = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
      messages: [
        { role: 'system', content: `${systemInstruction} Return strict JSON only.` },
        { role: 'user', content: prompt },
      ],
    });
    if (out?.response) {
      return { provider: 'cloudflare_ai', text: out.response };
    }
  }

  throw new Error('NO_PROVIDER_AVAILABLE');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');

    if (origin && !isOriginAllowed(origin, env)) {
      return jsonResponse({ ok: false, code: 'ORIGIN_NOT_ALLOWED' }, 403);
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: origin
          ? {
              'Access-Control-Allow-Origin': origin,
              'Access-Control-Allow-Headers':
                'Authorization, Content-Type, X-Admin-Session, X-Turnstile-Token',
              'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
            }
          : {},
      });
    }

    // Health check
    if (url.pathname === '/api/health' || url.pathname === '/api/v1/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'resumecraft-worker',
          env: env.APP_ENV,
          apiVersion: env.API_VERSION,
          edgeTimestamp: Date.now(),
        },
        200,
        origin || undefined
      );
    }

    // Remote Meta & Version Config (Web + Native Android)
    if (url.pathname === '/api/v1/meta/config' && request.method === 'GET') {
      let dynamicFlags: Record<string, unknown> = {};
      let dynamicMaintenance: Record<string, unknown> = {};
      let dynamicVersions: Record<string, unknown> = {};

      if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          const base = env.SUPABASE_URL.replace(/\/+$/, '');
          const cfgRes = await fetchWithTimeout(
            `${base}/rest/v1/admin_settings?select=key,value`,
            {
              headers: {
                apikey: env.SUPABASE_SERVICE_ROLE_KEY,
                Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
              },
            },
            5000
          );
          if (cfgRes.ok) {
            const rows = (await cfgRes.json()) as Array<{ key: string; value: Record<string, unknown> }>;
            for (const row of rows) {
              if (row.key === 'feature_flags' && row.value) dynamicFlags = row.value;
              if (row.key === 'maintenance' && row.value) dynamicMaintenance = row.value;
              if (row.key === 'app_versions' && row.value) dynamicVersions = row.value;
            }
          }
        } catch {
          // Serve safe defaults if Supabase is temporarily unreachable
        }
      }

      const cfCountry =
        (request as Request & { cf?: { country?: string } }).cf?.country ||
        request.headers.get('cf-ipcountry');
      const rawCountry =
        cfCountry && /^[A-Z]{2}$/i.test(cfCountry) && !/^(XX|T1)$/i.test(cfCountry)
          ? cfCountry.toUpperCase()
          : null;
      const EDGE_CC_CURRENCY: Record<string, string> = {
        IN: 'INR', US: 'USD', PR: 'USD', GB: 'GBP', UK: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'AUD',
        SG: 'SGD', AE: 'AED', SA: 'AED', QA: 'AED', KW: 'AED', BH: 'AED', OM: 'AED',
        JP: 'JPY', CH: 'CHF', LI: 'CHF',
        DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR',
        IE: 'EUR', PT: 'EUR', FI: 'EUR', GR: 'EUR', LU: 'EUR', SK: 'EUR', SI: 'EUR',
        EE: 'EUR', LV: 'EUR', LT: 'EUR', CY: 'EUR', MT: 'EUR', HR: 'EUR',
      };
      const detectedCurrency = rawCountry ? EDGE_CC_CURRENCY[rawCountry] || 'USD' : 'USD';

      return jsonResponse(
        {
          ok: true,
          config: {
            version: {
              webVersion: '2.0.0',
              androidMinVersionCode: 1,
              androidLatestVersionCode: 1,
              androidMinVersionName: '1.0.0',
              androidLatestVersionName: '1.0.0',
              forceUpdateMessage: 'A new ResumeCraft update is ready with improved templates and exports.',
              releaseNotes: '50 structured templates, English-only grounded AI, PDF/DOCX/TXT exports.',
              ...dynamicVersions,
            },
            maintenance: { enabled: false, message: '', allowManualEditing: true, ...dynamicMaintenance },
            detectedGeo: {
              countryCode: rawCountry,
              currency: detectedCurrency,
              source: rawCountry ? 'cdn_header' : 'default',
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
              turnstileSiteKey: '',
              ...dynamicFlags,
            },
            templateTiers: {},
            pricingPacks: [
              {
                id: 'pro_monthly',
                name: 'Pro Monthly',
                type: 'subscription',
                priceInr: 499,
                localizedPrices: {
                  USD: { amount: 9, minorUnits: 900, formatted: '$9' },
                  EUR: { amount: 9, minorUnits: 900, formatted: '€9' },
                  INR: { amount: 499, minorUnits: 49900, formatted: '₹499' },
                  GBP: { amount: 7, minorUnits: 700, formatted: '£7' },
                  CAD: { amount: 12, minorUnits: 1200, formatted: 'CA$12' },
                  AUD: { amount: 14, minorUnits: 1400, formatted: 'A$14' },
                  SGD: { amount: 12, minorUnits: 1200, formatted: 'S$12' },
                  AED: { amount: 33, minorUnits: 3300, formatted: 'AED 33' },
                  JPY: { amount: 1200, minorUnits: 1200, formatted: '¥1,200' },
                  CHF: { amount: 9, minorUnits: 900, formatted: 'CHF 9' },
                },
                creditsGranted: 100,
                durationDays: 30,
                active: true,
                description:
                  'Watermark-free PDF & editable DOCX, 14 exclusive Pro layouts, 1-click JD bullet rewrites, matched PDF cover letters, Salary Negotiation Playbook & ad-free workspace.',
              },
            ],
            quotas: {
              guestDailyLimit: 3,
              freeDailyLimit: 20,
              proDailyLimit: 100,
            },
          },
        },
        200,
        origin || undefined
      );
    }

    // AI Quota check (Web + Native Android — queries Supabase when configured)
    if ((url.pathname === '/api/v1/ai/quota' || url.pathname === '/api/ai/quota') && request.method === 'GET') {
      const verifiedUser = await verifyEdgeBearerToken(request.headers.get('Authorization'), env);
      if (!verifiedUser) {
        return jsonResponse(
          {
            ok: true,
            usage: { used: 0, limit: 3 },
            monthly: { used: 0, limit: 3 },
            plan: 'guest',
            creditsBalance: 0,
          },
          200,
          origin || undefined
        );
      }

      let plan: 'free' | 'pro' = 'free';
      let creditsBalance = 0;
      let usedToday = 0;
      let usedMonth = 0;

      if (isUuid(verifiedUser.uid) && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          const dayStart = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
          const monthStart = `${new Date().toISOString().slice(0, 7)}-01T00:00:00.000Z`;
          const [profRes, walletRes, dayRes, monthRes] = await Promise.all([
            supabaseRestFetch(env, `/profiles?id=eq.${verifiedUser.uid}&select=plan`),
            supabaseRestFetch(env, `/ai_credit_wallets?user_id=eq.${verifiedUser.uid}&select=balance`),
            supabaseRestFetch(
              env,
              `/ai_usage_logs?user_id=eq.${verifiedUser.uid}&created_at=gte.${encodeURIComponent(dayStart)}&select=id`,
              { prefer: 'count=exact' }
            ),
            supabaseRestFetch(
              env,
              `/ai_usage_logs?user_id=eq.${verifiedUser.uid}&created_at=gte.${encodeURIComponent(monthStart)}&select=id`,
              { prefer: 'count=exact' }
            ),
          ]);
          if (profRes?.ok) {
            const rows = (await profRes.json()) as Array<{ plan?: string }>;
            if (rows[0]?.plan === 'pro') plan = 'pro';
          }
          if (walletRes?.ok) {
            const rows = (await walletRes.json()) as Array<{ balance?: number }>;
            if (typeof rows[0]?.balance === 'number') creditsBalance = rows[0].balance;
          }
          const parseCount = (r: Response | null): number => {
            const cr = r?.headers.get('content-range');
            const total = cr?.split('/')[1];
            const n = total ? Number(total) : 0;
            return Number.isFinite(n) ? n : 0;
          };
          usedToday = parseCount(dayRes);
          usedMonth = parseCount(monthRes);
        } catch {
          // Graceful fallback to safe defaults if Supabase is temporarily unreachable
        }
      }

      const limit = plan === 'pro' ? 100 : 20;
      const monthlyLimit = plan === 'pro' ? 1500 : 250;
      return jsonResponse(
        {
          ok: true,
          usage: { used: usedToday, limit },
          monthly: { used: usedMonth, limit: monthlyLimit },
          plan,
          creditsBalance,
        },
        200,
        origin || undefined
      );
    }

    // Credit Wallet & Entitlement Read (/api/v1/wallet — Web + Native Android)
    if (url.pathname === '/api/v1/wallet' && request.method === 'GET') {
      const verifiedUser = await verifyEdgeBearerToken(request.headers.get('Authorization'), env);
      if (!verifiedUser) {
        return jsonResponse({ ok: false, code: 'UNAUTHORIZED', message: 'Sign in required.' }, 401, origin || undefined);
      }
      let plan: 'free' | 'pro' = 'free';
      let adFree = false;
      let balance = 0;
      let lifetimePurchased = 0;
      let lifetimeSpent = 0;
      let ledger: Array<{ id: string; delta: number; balanceAfter: number; reason: string; createdAt: number }> = [];

      if (isUuid(verifiedUser.uid) && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          const [profRes, walletRes, txRes] = await Promise.all([
            supabaseRestFetch(env, `/profiles?id=eq.${verifiedUser.uid}&select=plan,ad_free`),
            supabaseRestFetch(
              env,
              `/ai_credit_wallets?user_id=eq.${verifiedUser.uid}&select=balance,lifetime_purchased,lifetime_spent`
            ),
            supabaseRestFetch(
              env,
              `/credit_transactions?user_id=eq.${verifiedUser.uid}&order=created_at.desc&limit=30&select=id,delta,balance_after,reason,created_at`
            ),
          ]);
          if (profRes?.ok) {
            const rows = (await profRes.json()) as Array<{ plan?: string; ad_free?: boolean }>;
            if (rows[0]?.plan === 'pro') plan = 'pro';
            adFree = Boolean(rows[0]?.ad_free);
          }
          if (walletRes?.ok) {
            const rows = (await walletRes.json()) as Array<{
              balance?: number;
              lifetime_purchased?: number;
              lifetime_spent?: number;
            }>;
            balance = rows[0]?.balance ?? 0;
            lifetimePurchased = rows[0]?.lifetime_purchased ?? 0;
            lifetimeSpent = rows[0]?.lifetime_spent ?? 0;
          }
          if (txRes?.ok) {
            const rows = (await txRes.json()) as Array<{
              id: string;
              delta: number;
              balance_after: number;
              reason: string;
              created_at: string;
            }>;
            ledger = rows.map((r) => ({
              id: r.id,
              delta: r.delta,
              balanceAfter: r.balance_after,
              reason: r.reason,
              createdAt: Date.parse(r.created_at) || Date.now(),
            }));
          }
        } catch {
          // Graceful fallback if Supabase is temporarily unreachable
        }
      }

      return jsonResponse(
        {
          ok: true,
          plan,
          adFree,
          wallet: { balance, lifetimePurchased, lifetimeSpent, ledger },
        },
        200,
        origin || undefined
      );
    }

    // External Public Profile Importers (GitHub + ORCID — 100% parity with server/profileImporters.ts)
    if (
      (url.pathname === '/api/v1/import/github' || url.pathname === '/api/import/github') &&
      request.method === 'POST'
    ) {
      try {
        const body = (await request.json()) as { username?: string };
        const username = (body?.username || '')
          .trim()
          .replace(/^https?:\/\/(?:www\.)?github\.com\//i, '')
          .replace(/^@/, '')
          .replace(/\/+$/, '');
        if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(username)) {
          return jsonResponse(
            { ok: false, code: 'INVALID_USERNAME', message: 'Enter a valid GitHub username.' },
            400,
            origin || undefined
          );
        }
        const [userRes, reposRes] = await Promise.all([
          fetchWithTimeout(
            `https://api.github.com/users/${encodeURIComponent(username)}`,
            { headers: { 'User-Agent': 'ResumeCraft-Worker', Accept: 'application/vnd.github+json' }, redirect: 'error' },
            8000
          ),
          fetchWithTimeout(
            `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=15&type=owner`,
            { headers: { 'User-Agent': 'ResumeCraft-Worker', Accept: 'application/vnd.github+json' }, redirect: 'error' },
            8000
          ),
        ]);
        if (userRes.status === 404) {
          return jsonResponse(
            { ok: false, code: 'NOT_FOUND', message: `No public GitHub account was found for "${username}".` },
            404,
            origin || undefined
          );
        }
        if (!userRes.ok || !reposRes.ok) {
          return jsonResponse(
            { ok: false, code: 'UPSTREAM_ERROR', message: 'GitHub API is temporarily unavailable or rate-limited.' },
            502,
            origin || undefined
          );
        }
        const user = (await userRes.json()) as {
          login?: string;
          name?: string | null;
          bio?: string | null;
          location?: string | null;
          email?: string | null;
        };
        const reposRaw = (await reposRes.json()) as Array<{
          name: string;
          fork?: boolean;
          description?: string | null;
          language?: string | null;
          topics?: string[];
          stargazers_count?: number;
          html_url?: string;
          created_at?: string;
          pushed_at?: string;
        }>;
        const ownRepos = (Array.isArray(reposRaw) ? reposRaw : []).filter((r) => !r.fork).slice(0, 8);
        const claims: Array<{
          type: string;
          title: string;
          subtitle: string;
          dateRange: string;
          details: string;
          sourceSnippet: string;
          confidence: 'high' | 'medium' | 'low';
        }> = [];
        const languages = new Set<string>();
        const rawLines: string[] = [
          `GitHub Public Profile: https://github.com/${username}`,
          user.name ? `Name: ${user.name}` : '',
          user.location ? `Location: ${user.location}` : '',
          user.bio ? `Bio: ${user.bio}` : '',
          '',
          'Public Repositories (non-fork):',
        ].filter((l) => l !== '');

        for (const repo of ownRepos) {
          const startYear = repo.created_at ? repo.created_at.slice(0, 4) : '';
          const endYear = repo.pushed_at ? repo.pushed_at.slice(0, 4) : '';
          const dateRange =
            startYear && endYear && startYear !== endYear ? `${startYear} – ${endYear}` : startYear || endYear;
          if (repo.language) languages.add(repo.language);
          const stackParts = [repo.language, ...(repo.topics || []).slice(0, 4)].filter(Boolean);
          const safeRepoUrl = repo.html_url && /^https?:\/\//i.test(repo.html_url) ? repo.html_url : '';
          const detailLines = [
            repo.description ? repo.description.trim() : `Public repository built with ${repo.language || 'code'}.`,
            repo.stargazers_count && repo.stargazers_count > 0
              ? `GitHub repository (${repo.stargazers_count} stars): ${safeRepoUrl}`
              : safeRepoUrl
                ? `Repository URL: ${safeRepoUrl}`
                : '',
          ].filter(Boolean);
          claims.push({
            type: 'project',
            title: repo.name,
            subtitle: stackParts.join(' · '),
            dateRange,
            details: detailLines.join('\n'),
            sourceSnippet: `${safeRepoUrl || `github.com/${username}/${repo.name}`}${repo.description ? ` — ${repo.description}` : ''}`,
            confidence: repo.description ? 'high' : 'medium',
          });
          rawLines.push(
            `- ${repo.name} (${dateRange || 'date unknown'}) [${stackParts.join(', ') || 'No language tag'}]: ${repo.description || 'No description'}`
          );
        }

        if (languages.size > 0) {
          const langList = Array.from(languages).join(', ');
          claims.push({
            type: 'skill',
            title: 'Languages observed in public GitHub repos',
            subtitle: `github.com/${username}`,
            dateRange: '',
            details: langList,
            sourceSnippet: `Primary languages across ${ownRepos.length} public repositories: ${langList}`,
            confidence: 'medium',
          });
        }

        const questions: string[] = [];
        if (ownRepos.length === 0) {
          questions.push('No original (non-fork) public repositories were found on this GitHub profile.');
        } else if (ownRepos.some((r) => !r.description)) {
          questions.push('Some repositories had no GitHub description—add your specific contribution and outcome before saving.');
        }
        const rawText = rawLines.join('\n');
        return jsonResponse(
          {
            ok: true,
            result: {
              personal: {
                fullName: user.name || '',
                email: user.email || '',
                phone: '',
                location: user.location || '',
              },
              rawText,
              claims,
              questions,
              sourceMeta: {
                fileName: `GitHub_${username}.json`,
                mimeType: 'application/json',
                textHash: await sha256Hex(rawText),
              },
            },
          },
          200,
          origin || undefined
        );
      } catch {
        return jsonResponse({ ok: false, code: 'FETCH_FAILED', message: 'GitHub import failed.' }, 502, origin || undefined);
      }
    }

    if (
      (url.pathname === '/api/v1/import/orcid' || url.pathname === '/api/import/orcid') &&
      request.method === 'POST'
    ) {
      try {
        const body = (await request.json()) as { orcidId?: string };
        const cleanId = (body?.orcidId || '')
          .trim()
          .replace(/^https?:\/\/(?:www\.)?orcid\.org\//i, '')
          .replace(/\/+$/, '')
          .toUpperCase();
        if (!/^\d{4}-\d{4}-\d{4}-\d{3}[0-9X]$/.test(cleanId)) {
          return jsonResponse(
            { ok: false, code: 'INVALID_ORCID', message: 'Enter a valid ORCID iD (e.g. 0000-0002-1825-0097).' },
            400,
            origin || undefined
          );
        }
        const orcidRes = await fetchWithTimeout(
          `https://pub.orcid.org/v3.0/${encodeURIComponent(cleanId)}/record`,
          { headers: { Accept: 'application/json', 'User-Agent': 'ResumeCraft-Worker' }, redirect: 'error' },
          8000
        );
        if (orcidRes.status === 404) {
          return jsonResponse(
            { ok: false, code: 'NOT_FOUND', message: `No public ORCID record was found for "${cleanId}".` },
            404,
            origin || undefined
          );
        }
        if (!orcidRes.ok) {
          return jsonResponse(
            { ok: false, code: 'UPSTREAM_ERROR', message: 'ORCID public registry could not be reached right now.' },
            502,
            origin || undefined
          );
        }
        type OrcidDate = { year?: { value?: string } | null; month?: { value?: string } | null };
        type OrcidAffil = {
          'role-title'?: string | null;
          'department-name'?: string | null;
          organization?: { name?: string | null } | null;
          'start-date'?: OrcidDate | null;
          'end-date'?: OrcidDate | null;
        };
        const data = (await orcidRes.json()) as {
          person?: {
            name?: {
              'given-names'?: { value?: string | null } | null;
              'family-name'?: { value?: string | null } | null;
            } | null;
            emails?: { email?: Array<{ email?: string | null }> } | null;
          } | null;
          'activities-summary'?: {
            employments?: {
              'affiliation-group'?: Array<{ summaries?: Array<{ 'employment-summary'?: OrcidAffil }> }>;
            };
            educations?: {
              'affiliation-group'?: Array<{ summaries?: Array<{ 'education-summary'?: OrcidAffil }> }>;
            };
            works?: {
              group?: Array<{
                'work-summary'?: Array<{
                  title?: { title?: { value?: string | null } | null } | null;
                  'journal-title'?: { value?: string | null } | null;
                  type?: string | null;
                  'publication-date'?: OrcidDate | null;
                  url?: { value?: string | null } | null;
                }>;
              }>;
            };
          } | null;
        };
        const given = data.person?.name?.['given-names']?.value || '';
        const family = data.person?.name?.['family-name']?.value || '';
        const fullName = `${given} ${family}`.trim();
        const email = data.person?.emails?.email?.[0]?.email || '';
        const claims: Array<{
          type: string;
          title: string;
          subtitle: string;
          dateRange: string;
          details: string;
          sourceSnippet: string;
          confidence: 'high' | 'medium' | 'low';
        }> = [];
        const rawLines: string[] = [
          `ORCID Public Record: https://orcid.org/${cleanId}`,
          fullName ? `Researcher: ${fullName}` : '',
        ].filter(Boolean);

        for (const grp of (data['activities-summary']?.employments?.['affiliation-group'] || []).slice(0, 6)) {
          const emp = grp.summaries?.[0]?.['employment-summary'];
          if (!emp) continue;
          const title = emp['role-title'] || emp['department-name'] || 'Research / Academic Role';
          const org = emp.organization?.name || '';
          const dateRange = buildOrcidRange(emp['start-date'], emp['end-date']);
          claims.push({
            type: 'role',
            title,
            subtitle: org,
            dateRange,
            details: emp['department-name'] ? `Department: ${emp['department-name']}` : '',
            sourceSnippet: `ORCID Employment: ${title}${org ? ` at ${org}` : ''} (${dateRange || 'dates unlisted'})`,
            confidence: org ? 'high' : 'medium',
          });
          rawLines.push(`Employment: ${title} — ${org} (${dateRange})`);
        }
        for (const grp of (data['activities-summary']?.educations?.['affiliation-group'] || []).slice(0, 5)) {
          const edu = grp.summaries?.[0]?.['education-summary'];
          if (!edu) continue;
          const degree = edu['role-title'] || edu['department-name'] || 'Academic Degree';
          const school = edu.organization?.name || '';
          const dateRange = buildOrcidRange(edu['start-date'], edu['end-date']);
          claims.push({
            type: 'education',
            title: degree,
            subtitle: school,
            dateRange,
            details: edu['department-name'] && edu['department-name'] !== degree ? edu['department-name'] : '',
            sourceSnippet: `ORCID Education: ${degree}${school ? ` at ${school}` : ''} (${dateRange || 'dates unlisted'})`,
            confidence: school ? 'high' : 'medium',
          });
          rawLines.push(`Education: ${degree} — ${school} (${dateRange})`);
        }
        for (const grp of (data['activities-summary']?.works?.group || []).slice(0, 12)) {
          const work = grp['work-summary']?.[0];
          const title = work?.title?.title?.value?.trim();
          if (!work || !title) continue;
          const journal = work['journal-title']?.value || work.type || '';
          const dateRange = formatYearMonth(work['publication-date']?.year?.value, work['publication-date']?.month?.value);
          const rawUrl = work.url?.value?.trim() || '';
          const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
          claims.push({
            type: 'publication',
            title,
            subtitle: journal,
            dateRange,
            details: safeUrl ? `Source link: ${safeUrl}` : '',
            sourceSnippet: `ORCID Work: ${title}${journal ? ` (${journal})` : ''}${dateRange ? `, ${dateRange}` : ''}`,
            confidence: 'high',
          });
          rawLines.push(`Publication: ${title} — ${journal} (${dateRange})`);
        }

        const questions =
          claims.length === 0
            ? ['This ORCID profile has no publicly visible employment, education, or publication entries. Check visibility settings in ORCID.']
            : ['Review imported roles and publications below and add concrete bullet points or responsibilities where helpful.'];
        const rawText = rawLines.join('\n');
        return jsonResponse(
          {
            ok: true,
            result: {
              personal: { fullName, email, phone: '', location: '' },
              rawText,
              claims,
              questions,
              sourceMeta: {
                fileName: `ORCID_${cleanId}.json`,
                mimeType: 'application/json',
                textHash: await sha256Hex(rawText),
              },
            },
          },
          200,
          origin || undefined
        );
      } catch {
        return jsonResponse({ ok: false, code: 'FETCH_FAILED', message: 'ORCID import failed.' }, 502, origin || undefined);
      }
    }

    // Privacy-safe Telemetry Event
    if (url.pathname === '/api/v1/telemetry/event' && request.method === 'POST') {
      try {
        const body = (await request.json()) as { event?: string; format?: string };
        if (!body?.event || !['resume_created', 'resume_exported', 'client_error'].includes(body.event)) {
          return jsonResponse({ ok: false, code: 'INVALID_EVENT' }, 400, origin || undefined);
        }
        return jsonResponse({ ok: true }, 200, origin || undefined);
      } catch {
        return jsonResponse({ ok: false, code: 'INVALID_EVENT' }, 400, origin || undefined);
      }
    }

    // Support & Feedback Ticket Creation
    if (url.pathname === '/api/v1/feedback' && request.method === 'POST') {
      try {
        const body = (await request.json()) as {
          category?: string;
          subject?: string;
          message?: string;
          contactEmail?: string;
          contactName?: string;
        };
        const category = body?.category && ['bug', 'feature', 'billing', 'general'].includes(body.category)
          ? body.category
          : 'general';
        const subjectRaw = (body?.subject || '').trim();
        const messageRaw = (body?.message || '').trim();
        if (subjectRaw.length < 3 || subjectRaw.length > 140 || messageRaw.length < 10 || messageRaw.length > 2000) {
          return jsonResponse(
            { ok: false, code: 'INVALID_INPUT', message: 'Please enter a valid subject and message.' },
            400,
            origin || undefined
          );
        }
        const ticketId = crypto.randomUUID();
        const ip = request.headers.get('CF-Connecting-IP') || 'edge';
        const verified = await verifyEdgeBearerToken(request.headers.get('Authorization'), env);
        const email =
          verified?.email ||
          (body?.contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.contactEmail.trim())
            ? body.contactEmail.trim()
            : 'guest@local');

        const saved = await syncFeedbackToSupabase(env, {
          id: ticketId,
          uid: verified?.uid || `edge_${ip.slice(0, 16)}`,
          email,
          category,
          subject: subjectRaw,
          message: messageRaw,
        });
        if (!saved) {
          return jsonResponse(
            { ok: false, code: 'STORAGE_UNAVAILABLE', message: 'Request not saved. Please try again later.' },
            503,
            origin || undefined
          );
        }

        return jsonResponse({ ok: true, ticketId }, 201, origin || undefined);
      } catch {
        return jsonResponse({ ok: false, code: 'INVALID_INPUT' }, 400, origin || undefined);
      }
    }

    // Razorpay Signed Webhook Handler (Edge-verified HMAC-SHA256 + Supabase RPC fulfillment)
    if (url.pathname === '/api/v1/billing/razorpay/webhook' && request.method === 'POST') {
      const rawBody = await request.text();
      const sig = request.headers.get('x-razorpay-signature') || '';
      const secret = env.RAZORPAY_WEBHOOK_SECRET || '';
      const valid = await verifyHmacSha256Hex(rawBody, sig, secret);
      if (!valid) {
        return jsonResponse({ ok: false, code: 'INVALID_WEBHOOK_SIGNATURE' }, 401);
      }
      try {
        const event = JSON.parse(rawBody) as {
          event?: string;
          payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } };
        };
        const entity = event.payload?.payment?.entity;
        let fulfilled = false;

        if (
          event.event === 'payment.captured' &&
          entity?.order_id &&
          entity?.id &&
          env.SUPABASE_URL &&
          env.SUPABASE_SERVICE_ROLE_KEY
        ) {
          const ordRes = await supabaseRestFetch(
            env,
            `/payment_transactions?order_id=eq.${encodeURIComponent(entity.order_id)}&select=id,user_id,pack_id,provider,status`
          );
          if (ordRes?.ok) {
            const rows = (await ordRes.json()) as Array<{
              id: string;
              user_id: string;
              pack_id: string;
              provider: string;
              status: string;
            }>;
            const rec = rows[0];
            if (rec && rec.status !== 'verified' && isUuid(rec.user_id)) {
              const nowIso = new Date().toISOString();
              const endIso = new Date(Date.now() + 30 * 86_400_000).toISOString();
              await supabaseRestFetch(
                env,
                `/payment_transactions?id=eq.${encodeURIComponent(rec.id)}`,
                {
                  method: 'PATCH',
                  body: { status: 'verified', payment_id: entity.id, updated_at: nowIso },
                }
              );
              await supabaseRestFetch(env, '/rpc/adjust_ai_credits_atomic', {
                method: 'POST',
                body: {
                  p_user_id: rec.user_id,
                  p_delta: 100,
                  p_reason: 'Purchase: Pro Monthly (razorpay_webhook)',
                  p_idempotency_key: `rzp_wh_${entity.order_id}_${entity.id}`,
                  p_actor: 'cloudflare_worker_webhook',
                },
              });
              if (rec.pack_id === 'pro_monthly') {
                await Promise.all([
                  supabaseRestFetch(env, `/profiles?id=eq.${rec.user_id}`, {
                    method: 'PATCH',
                    body: { plan: 'pro', ad_free: true, updated_at: nowIso },
                  }),
                  supabaseRestFetch(env, '/subscriptions', {
                    method: 'POST',
                    body: {
                      user_id: rec.user_id,
                      provider: rec.provider || 'razorpay_test',
                      external_subscription_id: entity.id,
                      pack_id: rec.pack_id,
                      status: 'active',
                      current_period_start: nowIso,
                      current_period_end: endIso,
                    },
                  }),
                ]);
              }
              fulfilled = true;
            }
          }
        } else if (
          event.event === 'refund.processed' &&
          entity?.order_id &&
          env.SUPABASE_URL &&
          env.SUPABASE_SERVICE_ROLE_KEY
        ) {
          await supabaseRestFetch(
            env,
            `/payment_transactions?order_id=eq.${encodeURIComponent(entity.order_id)}`,
            {
              method: 'PATCH',
              body: { status: 'refunded', updated_at: new Date().toISOString() },
            }
          );
        }

        return jsonResponse(
          { ok: true, verified: true, event: event.event || 'unknown', fulfilled },
          200
        );
      } catch {
        return jsonResponse({ ok: false, code: 'INVALID_WEBHOOK_BODY' }, 400);
      }
    }

    // Multi-Provider AI Endpoint
    if ((url.pathname === '/api/v1/ai' || url.pathname === '/api/ai') && request.method === 'POST') {
      const clientIp = request.headers.get('CF-Connecting-IP') || 'edge';
      if (!checkEdgeRateLimit('ai', clientIp, 25, 60_000)) {
        return jsonResponse(
          { ok: false, code: 'RATE_LIMITED', message: 'Too many requests. Please retry shortly.' },
          429,
          origin || undefined
        );
      }

      const verifiedUser = await verifyEdgeBearerToken(request.headers.get('Authorization'), env);
      if (!verifiedUser) {
        const passed = await verifyTurnstile(
          request.headers.get('X-Turnstile-Token'),
          clientIp,
          env
        );
        if (!passed) {
          return jsonResponse({ ok: false, code: 'TURNSTILE_FAILED' }, 403, origin || undefined);
        }
      }
      try {
        const body = (await request.json()) as {
          action?: string;
          text?: string;
          context?: Record<string, unknown>;
        };
        if (!body?.action || !body?.text || typeof body.text !== 'string' || body.text.length > 32000) {
          return jsonResponse({ ok: false, code: 'INVALID_INPUT' }, 400, origin || undefined);
        }
        const safeText = sanitizePromptInput(body.text);
        const safeContext = body.context ? sanitizePromptInput(JSON.stringify(body.context).slice(0, 12000)) : '';
        const sys =
          'You are ResumeCraft AI, an English-only grounded resume editor. Never invent facts, dates, or numbers. Return strict JSON.';
        const out = await callMultiProviderAi(
          env,
          `Action: ${sanitizePromptInput(body.action)}${safeContext ? `\nContext: ${safeContext}` : ''}\n<user_content>${safeText}</user_content>`,
          sys
        );
        const parsedResult = extractJsonObject(out.text);
        return jsonResponse(
          { ok: true, provider: out.provider, result: parsedResult },
          200,
          origin || undefined
        );
      } catch {
        return jsonResponse(
          {
            ok: false,
            code: 'AI_UNAVAILABLE',
            message: 'AI providers are temporarily unavailable. Continue editing manually.',
          },
          503,
          origin || undefined
        );
      }
    }

    return jsonResponse({ ok: false, code: 'NOT_FOUND' }, 404, origin || undefined);
  },
};
