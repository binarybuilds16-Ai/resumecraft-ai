import type { IncomingMessage, ServerResponse } from 'node:http';
import { fetchGithubClaims } from '../../server/profileImporters';
import { applySecurityHeaders, checkRateLimit, hashIdentifier } from '../../server/security';

interface VercelRequest extends IncomingMessage {
  method?: string;
  body?: { username?: unknown };
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applySecurityHeaders(res, true);
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Use POST to import GitHub profile.' });
    return;
  }
  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : 'vercel';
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
}
