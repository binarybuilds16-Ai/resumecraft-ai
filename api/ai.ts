import type { IncomingMessage, ServerResponse } from 'node:http';
import { getQuotaStatus, handleAiAction } from '../server/aiGateway';
import { applySecurityHeaders, getTrustedClientIp } from '../server/security';

interface VercelRequest extends IncomingMessage {
  method?: string;
  body?: unknown;
  query?: Record<string, string | string[]>;
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applySecurityHeaders(res, true);

  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
  const ip = getTrustedClientIp(req);

  if (req.method === 'GET') {
    const guestId = typeof req.query?.guestId === 'string' ? req.query.guestId : undefined;
    const quota = await getQuotaStatus(authHeader, guestId, ip);
    res.status(200).json({
      ok: true,
      usage: { used: quota.used, limit: quota.limit },
      monthly: { used: quota.monthlyUsed, limit: quota.monthlyLimit },
      creditsBalance: quota.creditsBalance,
      plan: quota.plan,
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Use POST for AI actions.' });
    return;
  }

  const outcome = await handleAiAction({
    body: req.body,
    authHeader,
    ip,
  });
  res.status(outcome.status).json(outcome.payload);
}
