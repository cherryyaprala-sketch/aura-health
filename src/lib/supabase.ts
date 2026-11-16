import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Resolves the public Supabase URL for browser environments.
 */
export function getClientSupabaseUrl(): string | undefined {
  const meta = import.meta as any;
  const url = meta?.env?.VITE_SUPABASE_URL;
  return typeof url === 'string' && url.trim().length > 0 ? url.trim() : undefined;
}

/**
 * Resolves the public publishable/anonymous Supabase key.
 * STRICT SECURITY INVARIANT:
 * - Must strictly be an anonymous / publishable key.
 * - Under NO circumstances can this be a service_role secret.
 */
export function getClientSupabaseAnonKey(): string | undefined {
  const meta = import.meta as any;
  const key =
    meta?.env?.VITE_SUPABASE_PUBLISHABLE_KEY || meta?.env?.VITE_SUPABASE_ANON_KEY;

  if (!key || typeof key !== 'string' || key.trim().length === 0) {
    return undefined;
  }

  const trimmed = key.trim();

  // Defensive sanity check: Ensure role is not service_role
  try {
    const parts = trimmed.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(atob(parts[1]));
      if (payload.role === 'service_role') {
        throw new Error(
          'CRITICAL SECURITY VIOLATION: service_role key must NEVER be loaded into frontend client code!'
        );
      }
    }
  } catch (err: any) {
    if (err.message?.includes('CRITICAL SECURITY VIOLATION')) {
      throw err;
    }
  }

  return trimmed;
}

export function isSupabaseConfigured(): boolean {
  const meta = import.meta as any;
  const mode = meta?.env?.VITE_DATA_SOURCE;
  const url = getClientSupabaseUrl();
  const key = getClientSupabaseAnonKey();
  return Boolean(url && key && (mode === 'supabase' || !mode || mode === 'auto'));
}

let supabaseInstance: SupabaseClient | null = null;

/**
 * Returns singleton Supabase browser client if configured, or null in offline synthetic mode.
 */
export function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance;

  const url = getClientSupabaseUrl();
  const key = getClientSupabaseAnonKey();

  if (!url || !key) return null;

  supabaseInstance = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return supabaseInstance;
}
