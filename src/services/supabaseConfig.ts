/**
 * Env-gated Supabase configuration helper.
 * Keeps the AI Studio Firebase runtime 100% operational today while allowing
 * zero-rewrite cutover to Supabase Auth, PostgreSQL, and Storage when
 * VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured on Cloudflare Pages.
 */

export interface SupabaseClientConfig {
  url: string;
  anonKey: string;
  enabled: boolean;
}

export function getSupabaseConfig(): SupabaseClientConfig {
  const url = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
  return {
    url,
    anonKey,
    enabled: Boolean(url && anonKey && /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)),
  };
}

export async function supabaseRestFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    accessToken?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg.enabled) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
  const headers: Record<string, string> = {
    apikey: cfg.anonKey,
    'Content-Type': 'application/json',
  };
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }
  const res = await fetch(`${cfg.url}/rest/v1${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`SUPABASE_HTTP_${res.status}`);
  }
  return (await res.json()) as T;
}
