import type { IncomingMessage, ServerResponse } from 'node:http';
import { applySecurityHeaders } from '../server/security';

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

export default function handler(_req: IncomingMessage, res: VercelResponse) {
  applySecurityHeaders(res, true);
  res.status(200).json({ ok: true, service: 'resumecraft-api' });
}
