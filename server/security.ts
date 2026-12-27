import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';


interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;
let cachedProjectId: string | null = null;

function getFirebaseProjectId(): string {
  if (cachedProjectId !== null) return cachedProjectId;
  const fromEnv = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  if (fromEnv && /^[a-z0-9-]+$/i.test(fromEnv.trim())) {
    cachedProjectId = fromEnv.trim();
    return cachedProjectId;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    if (typeof parsed.projectId === 'string' && /^[a-z0-9-]+$/i.test(parsed.projectId)) {
      cachedProjectId = parsed.projectId;
      return cachedProjectId;
    }
  } catch {
    // Config file may be absent in isolated test environments
  }
  cachedProjectId = '';
  return cachedProjectId;
}

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL, {
    headers: { Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) {
    throw new Error('CERT_FETCH_FAILED');
  }

  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(86400, Math.max(60, Number(maxAgeMatch[1]))) : 3600;
  const certs = (await res.json()) as Record<string, string>;

  certCache = {
    certs,
    expiresAt: now + maxAgeSec * 1000,
  };
  return certs;
}

export interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  provider: 'firebase' | 'supabase';
}

export type VerifiedFirebaseUser = VerifiedUser;

/**
 * Cryptographically verifies a Firebase ID token against Google's official X.509
 * public certificates (RS256), validating signature, issuer, audience, and expiry.
 */
export async function verifyFirebaseIdToken(rawToken: string): Promise<VerifiedUser | null> {
  if (!rawToken || rawToken.length > 8192) return null;
  const parts = rawToken.split('.');
  if (parts.length !== 3) return null;

  const projectId = getFirebaseProjectId();
  if (!projectId) return null;

  let header: { alg?: unknown; kid?: unknown };
  let payload: {
    aud?: unknown;
    iss?: unknown;
    sub?: unknown;
    email?: unknown;
    exp?: unknown;
    iat?: unknown;
    email_verified?: unknown;
  };

  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as typeof header;
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as typeof payload;
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;
  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const expectedIss = `https://securetoken.google.com/${projectId}`;

  if (
    payload.aud !== projectId ||
    payload.iss !== expectedIss ||
    !sub ||
    sub.length > 128 ||
    !/^[a-zA-Z0-9_-]+$/.test(sub) ||
    exp <= nowSec ||
    iat > nowSec + 300
  ) {
    return null;
  }

  try {
    const certs = await getGooglePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();

    const sigBuf = Buffer.from(parts[2], 'base64url');
    const validSig = verifier.verify(certPem, sigBuf);
    if (!validSig) return null;

    return {
      uid: sub,
      email,
      emailVerified: payload.email_verified === true,
      provider: 'firebase',
    };
  } catch {
    return null;
  }
}

/**
 * Cryptographically verifies a Supabase Auth JWT (HS256) when SUPABASE_JWT_SECRET
 * is configured, enabling seamless dual-mode or cutover migration to Supabase Auth.
 */
export function verifySupabaseJwt(rawToken: string): VerifiedUser | null {
  const jwtSecret = process.env.SUPABASE_JWT_SECRET?.trim();
  if (!jwtSecret || jwtSecret.length < 32 || !rawToken || rawToken.length > 8192) return null;
  const parts = rawToken.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      alg?: unknown;
    };
    if (header.alg !== 'HS256') return null;

    const expectedSig = crypto
      .createHmac('sha256', jwtSecret)
      .update(`${parts[0]}.${parts[1]}`)
      .digest();
    const providedSig = Buffer.from(parts[2], 'base64url');
    if (
      expectedSig.length !== providedSig.length ||
      !crypto.timingSafeEqual(expectedSig, providedSig)
    ) {
      return null;
    }

    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      sub?: unknown;
      email?: unknown;
      exp?: unknown;
      iat?: unknown;
      nbf?: unknown;
      iss?: unknown;
      aud?: unknown;
      role?: unknown;
      email_confirmed_at?: unknown;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    const configuredSupabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
    const expectedIss = configuredSupabaseUrl ? `${configuredSupabaseUrl}/auth/v1` : null;

    if (
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      payload.sub.length > 128 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      (typeof payload.iat === 'number' && payload.iat > nowSec + 300) ||
      (typeof payload.nbf === 'number' && payload.nbf > nowSec + 300) ||
      (expectedIss && payload.iss !== expectedIss) ||
      payload.aud !== 'authenticated' ||
      (payload.role !== undefined && payload.role !== 'authenticated')
    ) {
      return null;
    }

    const emailVerified =
      payload.email_verified === true ||
      (typeof payload.email_confirmed_at === 'string' && payload.email_confirmed_at.length > 0);

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
      emailVerified,
      provider: 'supabase',
    };
  } catch {
    return null;
  }
}

/**
 * Verifies an Authorization Bearer token against Firebase Auth or Supabase Auth.
 */
export async function verifyBearerAuth(authHeader: string | undefined): Promise<VerifiedUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  // Try Firebase RS256 first, then Supabase HS256 if configured
  const fb = await verifyFirebaseIdToken(token);
  if (fb) return fb;
  return verifySupabaseJwt(token);
}

/**
 * Server-side Admin RBAC allowlist. Never trusts client flags or self-claimed roles.
 */
export function getAdminEmailAllowlist(): string[] {
  const configured = process.env.ADMIN_EMAILS || '';
  return configured
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'));
}

export function isAdminUser(user: VerifiedUser | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return getAdminEmailAllowlist().includes(user.email.toLowerCase());
}

// ---------------------------------------------------------------------------
// RFC 6238 TOTP (HMAC-SHA1) Admin Step-Up MFA + Signed Short-Lived Session
// ---------------------------------------------------------------------------

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function computeTotp(secretBase32: string, stepCounter: number): string {
  const key = base32Decode(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(stepCounter));
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    (((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff)) %
    1_000_000;
  return code.toString().padStart(6, '0');
}

// Runtime-enrolled TOTP secret if ADMIN_TOTP_SECRET env var isn't set yet
let runtimeEnrolledTotpSecret: string | null = null;
let pendingEnrollmentSecret: string | null = null;
let ephemeralSessionSeed: string | null = null;
const lastUsedTotpStep = new Map<string, number>();
const revokedAdminJtis = new Map<string, number>();

function getSessionSigningKey(): Buffer {
  const configuredSeed = process.env.ADMIN_SESSION_SECRET?.trim();
  if (!configuredSeed) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('ADMIN_SESSION_SECRET_REQUIRED');
    }
    if (!ephemeralSessionSeed) {
      ephemeralSessionSeed = crypto.randomBytes(32).toString('hex');
    }
  }
  const envSeed = configuredSeed || ephemeralSessionSeed!;
  return crypto.createHash('sha256').update(`admin-session:${envSeed}`).digest();
}

export function getAdminMfaStatus(adminEmail: string): {
  configured: boolean;
  source: 'env' | 'enrolled' | 'pending_setup';
  setupSecret?: string;
  otpauthUri?: string;
  previewCodeHint?: string;
} {
  const envSecret = process.env.ADMIN_TOTP_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return { configured: true, source: 'env' };
  }
  if (runtimeEnrolledTotpSecret) {
    return { configured: true, source: 'enrolled' };
  }
  if (!pendingEnrollmentSecret) {
    pendingEnrollmentSecret = base32Encode(crypto.randomBytes(20));
  }
  const issuer = encodeURIComponent('ResumeCraft AI Admin');
  const label = encodeURIComponent(`ResumeCraft AI:${adminEmail}`);
  const otpauthUri = `otpauth://totp/${label}?secret=${pendingEnrollmentSecret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;

  // In non-production preview, include the current computed TOTP code ONLY to the
  // already cryptographically authenticated admin so first-run setup never locks out preview.
  const isDev = process.env.NODE_ENV !== 'production';
  const step = Math.floor(Date.now() / 1000 / 30);
  return {
    configured: false,
    source: 'pending_setup',
    setupSecret: pendingEnrollmentSecret,
    otpauthUri,
    previewCodeHint: isDev ? computeTotp(pendingEnrollmentSecret, step) : undefined,
  };
}

export function verifyAdminTotpCode(code: string, adminUid = 'global'): boolean {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;

  const activeSecret =
    process.env.ADMIN_TOTP_SECRET?.trim() || runtimeEnrolledTotpSecret || pendingEnrollmentSecret;
  if (!activeSecret) return false;

  const step = Math.floor(Date.now() / 1000 / 30);
  const lastStep = lastUsedTotpStep.get(adminUid) ?? -1;
  for (const drift of [-1, 0, 1]) {
    const candidateStep = step + drift;
    const expected = computeTotp(activeSecret, candidateStep);
    if (
      expected.length === normalized.length &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(normalized))
    ) {
      if (candidateStep <= lastStep) {
        return false;
      }
      lastUsedTotpStep.set(adminUid, candidateStep);
      if (!process.env.ADMIN_TOTP_SECRET && !runtimeEnrolledTotpSecret && pendingEnrollmentSecret) {
        runtimeEnrolledTotpSecret = pendingEnrollmentSecret;
      }
      return true;
    }
  }
  return false;
}

export function issueAdminMfaSessionToken(uid: string, email: string): {
  token: string;
  expiresAt: number;
} {
  const expiresAt = Date.now() + 30 * 60 * 1000; // 30 minutes
  const jti = crypto.randomBytes(16).toString('hex');
  const payload = Buffer.from(JSON.stringify({ uid, email, exp: expiresAt, jti })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

export function revokeAdminMfaSessionToken(token: string | undefined): void {
  if (!token || !token.includes('.')) return;
  const now = Date.now();
  for (const [k, exp] of revokedAdminJtis.entries()) {
    if (exp <= now) revokedAdminJtis.delete(k);
  }
  const [payload] = token.split('.');
  if (!payload) return;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      jti?: string;
      exp?: number;
    };
    if (typeof decoded.jti === 'string' && typeof decoded.exp === 'number' && decoded.exp > now) {
      revokedAdminJtis.set(decoded.jti, decoded.exp);
    }
  } catch {
    // ignore malformed token
  }
}

export function verifyAdminMfaSessionToken(token: string | undefined, expectedUid: string): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  try {
    const expectedSig = crypto
      .createHmac('sha256', getSessionSigningKey())
      .update(payload)
      .digest('base64url');
    if (
      expectedSig.length !== sig.length ||
      !crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(sig))
    ) {
      return false;
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
      jti?: string;
    };
    if (typeof decoded.jti === 'string' && revokedAdminJtis.has(decoded.jti)) {
      return false;
    }
    return decoded.uid === expectedUid && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Cloudflare Turnstile Server-Side Verification
// ---------------------------------------------------------------------------

export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string | undefined
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { ok: true, skipped: true };
  }
  if (!token || token.length > 2048) {
    return { ok: false, error: 'Bot verification challenge is required.' };
  }
  try {
    const body = new URLSearchParams({
      secret,
      response: token,
    });
    if (remoteIp) body.set('remoteip', remoteIp);

    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return { ok: false, error: 'Could not verify Turnstile challenge.' };
    }
    const data = (await res.json()) as { success?: boolean };
    return data.success ? { ok: true } : { ok: false, error: 'Turnstile verification failed.' };
  } catch {
    return { ok: false, error: 'Turnstile verification timed out.' };
  }
}

// ---------------------------------------------------------------------------
// Input Hardening, Prompt Injection Protection & SSRF URL Guards
// ---------------------------------------------------------------------------

/**
 * Strips non-printable control characters and breaks up attempts to close
 * our <user_content> prompt boundaries.
 */
export function sanitizePromptInput(raw: string): string {
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/<\/?user_content>/gi, '[user_content]')
    .replace(/<\/?system_instructions?>/gi, '[system]')
    .trim();
}

const PRIVATE_IP_PATTERNS = [
  /^localhost$/i,
  /^metadata\.google\.internal$/i,
  /^metadata\.goog$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\./,
  /^::1$/,
  /^::ffff:/i,
  /^fc[0-9a-f]{2}:/i,
  /^fd[0-9a-f]{2}:/i,
  /^fe80:/i,
  /^0x[0-9a-f]+$/i,
  /^\d+$/,
];

/**
 * Strict URL validation rejecting dangerous schemes (javascript:, data:, file:)
 * and private/link-local/loopback hosts to prevent XSS and SSRF.
 */
export function isSafeExternalUrl(rawUrl: string, allowedHosts?: string[]): boolean {
  if (!rawUrl || rawUrl.length > 2048) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (PRIVATE_IP_PATTERNS.some((re) => re.test(host))) return false;
    if (allowedHosts && allowedHosts.length > 0) {
      return allowedHosts.includes(host);
    }
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Origin / CORS Validation & Client IP Extraction
// ---------------------------------------------------------------------------

export function getTrustedClientIp(req: IncomingMessage & { ip?: string }): string {
  // Only enable behind a trusted Cloudflare ingress.
  const trustCf = process.env.TRUST_CF_HEADERS === '1';
  if (trustCf) {
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  }

  // Express req.ip respects app.set('trust proxy', ...) (defaults to 'loopback')
  if (req.ip && req.ip.trim()) return req.ip.trim();

  if (process.env.TRUST_PROXY === 'true') {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const parts = xff
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length > 0) return parts[0];
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function isOriginAllowed(origin: string | undefined, hostHeader: string | undefined): boolean {
  // Non-browser / same-origin requests without Origin header are allowed
  if (!origin) return true;
  try {
    const parsedOrigin = new URL(origin);
    if (!['http:', 'https:'].includes(parsedOrigin.protocol) || parsedOrigin.origin !== origin) return false;
    if (process.env.NODE_ENV === 'production' && parsedOrigin.protocol !== 'https:') return false;
    if (hostHeader && parsedOrigin.host.toLowerCase() === hostHeader.toLowerCase()) {
      return true;
    }
    const configured = [process.env.APP_URL, ...(process.env.ALLOWED_ORIGINS || '').split(',')]
      .map((v) => v?.trim())
      .filter(Boolean) as string[];
    for (const allowed of configured) {
      try {
        if (new URL(allowed).origin === parsedOrigin.origin) return true;
      } catch {
        // ignore invalid env entries
      }
    }
    // Allow local loopback development origins; deploy origins must be configured via APP_URL / ALLOWED_ORIGINS
    if (process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1'].includes(parsedOrigin.hostname)) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Hashing, Rate Limiting, Security Headers & PII-Redacted Structured Logs
// ---------------------------------------------------------------------------

export function hashIdentifier(input: string): string {
  return crypto.createHash('sha256').update(input || 'anon').digest('hex').slice(0, 24);
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKETS = 10_000;

export function checkRateLimit(
  scope: string,
  identifier: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  const key = `${scope}:${identifier}`;

  if (rateBuckets.size >= MAX_RATE_BUCKETS) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now) {
        rateBuckets.delete(k);
      }
      if (rateBuckets.size < MAX_RATE_BUCKETS * 0.8) break;
    }
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      const oldest = rateBuckets.keys().next().value;
      if (oldest) rateBuckets.delete(oldest);
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, maxRequests - 1) };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec, remaining: 0 };
  }

  existing.count += 1;
  rateBuckets.set(key, existing);
  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, maxRequests - existing.count),
  };
}

export function applySecurityHeaders(res: ServerResponse, isApi: boolean): void {
  res.setHeader('X-Frame-Options', 'DENY');
  if (isApi || process.env.NODE_ENV === 'production') {
    res.setHeader('Content-Security-Policy', isApi ? "default-src 'none'; frame-ancestors 'none'" : "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; script-src 'self' 'wasm-unsafe-eval' https://apis.google.com https://www.gstatic.com https://checkout.razorpay.com https://challenges.cloudflare.com https://cdn.jsdelivr.net; worker-src 'self' blob: https://cdn.jsdelivr.net");
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (isApi) {
    res.setHeader('Cache-Control', 'no-store, private, max-age=0');
    res.setHeader('Pragma', 'no-cache');
  }
}

const SENSITIVE_KEY_RE = /(api[_-]?key|secret|token|password|authorization|signature|cookie|email|phone|resume|text)/i;

export function redactForLog(data: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      clean[k] = '[REDACTED]';
    } else if (typeof v === 'string' && v.length > 240) {
      clean[k] = `${v.slice(0, 120)}...[truncated]`;
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export function structuredLog(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...redactForLog(meta),
  };
  if (level === 'error') {
    console.error(JSON.stringify(payload));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(payload));
  } else if (process.env.LOG_LEVEL !== 'silent') {
    console.log(JSON.stringify(payload));
  }
}
