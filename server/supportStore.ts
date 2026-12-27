import type { FeedbackTicket } from './platformStore.ts';
import { z } from 'zod';

const row = z.object({
  id: z.string().uuid(), user_id: z.string().nullable(), email: z.string(),
  category: z.enum(['general', 'billing', 'feature', 'bug']),
  subject: z.string(), message: z.string(), admin_note: z.string(),
  status: z.enum(['open', 'in_progress', 'resolved']),
  created_at: z.string().datetime({ offset: true }), updated_at: z.string().datetime({ offset: true }),
}).transform((ticket): FeedbackTicket => ({
  id: ticket.id, uid: ticket.user_id ?? '', email: ticket.email, category: ticket.category,
  subject: ticket.subject, message: ticket.message, status: ticket.status, adminNote: ticket.admin_note,
  createdAt: Date.parse(ticket.created_at), updatedAt: Date.parse(ticket.updated_at),
}));

export function supportStore(env: NodeJS.ProcessEnv = process.env, request = fetch) {
  if (env.NODE_ENV === 'test') return null;
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = env.SUPABASE_SUPPORT_SECRET_KEY?.trim() || env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;

  async function run(method: string, query: string, body?: object) {
    if (!url?.startsWith('https://') || !key) throw new Error('Invalid support configuration');
    const res = await request(url + '/rest/v1/feedback_tickets' + query, {
      method, headers: {
        apikey: key, 'Content-Type': 'application/json',
        ...(key.startsWith('sb_secret_') ? {} : { Authorization: 'Bearer ' + key }),
        Prefer: 'return=representation',
      },
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error('Support storage unavailable');
    return z.array(row).parse(await res.json());
  }

  return {
    async insert(ticket: FeedbackTicket) {
      const rows = await run('POST', '', {
        id: ticket.id, user_id: z.string().uuid().safeParse(ticket.uid).success ? ticket.uid : null,
        email: ticket.email, category: ticket.category, subject: ticket.subject, message: ticket.message,
        status: ticket.status, admin_note: ticket.adminNote,
      });
      return rows.length === 1 && rows[0].id === ticket.id;
    },
    list: () => run('GET', '?order=created_at.desc,id.asc&limit=80'),
    async update(id: string, status: FeedbackTicket['status'], note: string) {
      if (!z.string().uuid().safeParse(id).success) return undefined;
      const rows = await run('PATCH', '?id=eq.' + id, {
        status, admin_note: note, updated_at: new Date().toISOString(),
      });
      return rows[0];
    },
  };
}
