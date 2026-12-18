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
    if (header.alg === 'HS256' && env.SUPABASE_JWT_SECRET) {
      if (payload.aud !== 'authenticated') return null;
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
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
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

async function syncFeedbackToSupabase(
  env: Env,
  row: { id: string; uid: string; email: string; category: string; subject: string; message: string }
): Promise<void> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const base = env.SUPABASE_URL.replace(/\/+$/, '');
    await fetchWithTimeout(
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
          user_id: null,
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
  } catch {
    // Non-blocking fallback persistence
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
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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

    // AI Quota check (Web + Native Android)
    if ((url.pathname === '/api/v1/ai/quota' || url.pathname === '/api/ai/quota') && request.method === 'GET') {
      const verifiedUser = await verifyEdgeBearerToken(request.headers.get('Authorization'), env);
      const limit = verifiedUser ? 20 : 3;
      return jsonResponse(
        {
          ok: true,
          usage: { used: 0, limit },
          plan: 'free',
          creditsBalance: 0,
        },
        200,
        origin || undefined
      );
    }

    // External Public Profile Importers (GitHub + ORCID)
    if (
      (url.pathname === '/api/v1/import/github' || url.pathname === '/api/import/github') &&
      request.method === 'POST'
    ) {
      try {
        const body = (await request.json()) as { username?: string };
        const username = (body?.username || '').trim().replace(/^@/, '');
        if (!/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(username)) {
          return jsonResponse({ ok: false, message: 'Enter a valid GitHub username.' }, 400, origin || undefined);
        }
        const [userRes, reposRes] = await Promise.all([
          fetchWithTimeout(
            `https://api.github.com/users/${encodeURIComponent(username)}`,
            { headers: { 'User-Agent': 'ResumeCraft-Worker', Accept: 'application/vnd.github+json' } },
            8000
          ),
          fetchWithTimeout(
            `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=8`,
            { headers: { 'User-Agent': 'ResumeCraft-Worker', Accept: 'application/vnd.github+json' } },
            8000
          ),
        ]);
        if (!userRes.ok) {
          return jsonResponse({ ok: false, message: `GitHub user "${username}" not found.` }, 404, origin || undefined);
        }
        const profile = (await userRes.json()) as {
          login: string;
          name?: string;
          bio?: string;
          html_url: string;
        };
        const repos = reposRes.ok
          ? ((await reposRes.json()) as Array<{
              name: string;
              description?: string;
              html_url: string;
              language?: string;
              fork?: boolean;
              stargazers_count?: number;
            }>)
          : [];
        const items = repos
          .filter((r) => !r.fork)
          .slice(0, 6)
          .map((repo) => ({
            type: 'project',
            title: repo.name,
            subtitle: repo.language ? `${repo.language} · GitHub` : 'GitHub repository',
            bullets: [
              repo.description || `Open-source project "${repo.name}" maintained on GitHub.`,
              ...(repo.stargazers_count && repo.stargazers_count > 0
                ? [`Received ${repo.stargazers_count} stars on GitHub.`]
                : []),
            ],
            tags: repo.language ? [repo.language] : [],
            sourceUrl: repo.html_url,
          }));
        return jsonResponse(
          {
            ok: true,
            profile: {
              name: profile.name || profile.login,
              bio: profile.bio || '',
              url: profile.html_url,
            },
            items,
          },
          200,
          origin || undefined
        );
      } catch {
        return jsonResponse({ ok: false, message: 'GitHub import failed.' }, 502, origin || undefined);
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
          .replace(/^https?:\/\/orcid\.org\//i, '')
          .toUpperCase();
        if (!/^\d{4}-\d{4}-\d{4}-\d{3}[0-9X]$/.test(cleanId)) {
          return jsonResponse(
            { ok: false, message: 'Enter a valid ORCID iD (e.g. 0000-0002-1825-0097).' },
            400,
            origin || undefined
          );
        }
        const orcidRes = await fetchWithTimeout(
          `https://pub.orcid.org/v3.0/${encodeURIComponent(cleanId)}/works`,
          { headers: { Accept: 'application/json' } },
          8000
        );
        if (!orcidRes.ok) {
          return jsonResponse({ ok: false, message: 'ORCID record not found or private.' }, 404, origin || undefined);
        }
        const data = (await orcidRes.json()) as {
          group?: Array<{
            'work-summary'?: Array<{
              title?: { title?: { value?: string } };
              'journal-title'?: { value?: string };
              'publication-date'?: { year?: { value?: string } };
              url?: { value?: string };
            }>;
          }>;
        };
        const items = (data.group || [])
          .slice(0, 8)
          .map((g) => g['work-summary']?.[0])
          .filter((w): w is NonNullable<typeof w> => Boolean(w?.title?.title?.value))
          .map((w) => {
            const rawUrl = w.url?.value?.trim() || '';
            const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://orcid.org/${cleanId}`;
            return {
              type: 'publication',
              title: w.title!.title!.value!,
              subtitle: w['journal-title']?.value || 'Peer-reviewed publication',
              date: w['publication-date']?.year?.value || '',
              sourceUrl: safeUrl,
            };
          });
        return jsonResponse({ ok: true, items }, 200, origin || undefined);
      } catch {
        return jsonResponse({ ok: false, message: 'ORCID import failed.' }, 502, origin || undefined);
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
        const ticketId = `tkt_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
        const ip = request.headers.get('CF-Connecting-IP') || 'edge';
        const email =
          body?.contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.contactEmail.trim())
            ? body.contactEmail.trim()
            : 'guest@local';
        const subject = body?.contactName?.trim()
          ? `${subjectRaw} (${body.contactName.trim().slice(0, 60)})`
          : subjectRaw;

        await syncFeedbackToSupabase(env, {
          id: ticketId,
          uid: `edge_${ip.slice(0, 16)}`,
          email,
          category,
          subject,
          message: messageRaw,
        });

        return jsonResponse({ ok: true, ticketId }, 201, origin || undefined);
      } catch {
        return jsonResponse({ ok: false, code: 'INVALID_INPUT' }, 400, origin || undefined);
      }
    }

    // Razorpay Signed Webhook Handler (Edge-verified HMAC-SHA256)
    if (url.pathname === '/api/v1/billing/razorpay/webhook' && request.method === 'POST') {
      const rawBody = await request.text();
      const sig = request.headers.get('x-razorpay-signature') || '';
      const secret = env.RAZORPAY_WEBHOOK_SECRET || env.RAZORPAY_KEY_SECRET || '';
      const valid = await verifyHmacSha256Hex(rawBody, sig, secret);
      if (!valid) {
        return jsonResponse({ ok: false, code: 'INVALID_WEBHOOK_SIGNATURE' }, 401);
      }
      return jsonResponse({ ok: true, verified: true }, 200);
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
