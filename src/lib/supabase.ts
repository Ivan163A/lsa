import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './constants';
import { lsKeys } from './storage';

export const isSupabaseConfigured =
  !SUPABASE_URL.includes('YOUR_') && !SUPABASE_ANON_KEY.includes('YOUR_');

let _client: SupabaseClient | null = null;
let _loading: Promise<SupabaseClient | null> | null = null;

export function getSupabaseSync(): SupabaseClient | null {
  return _client;
}

export async function loadSupabase(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured) return null;
  if (_client) return _client;
  if (!_loading) {
    _loading = import('@supabase/supabase-js')
      .then(({ createClient }) => {
        _client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        return _client;
      })
      .catch(() => {
        _loading = null;
        return null;
      });
  }
  return _loading;
}

export function hasStoredSupabaseSession(): boolean {
  if (lsKeys().some((k) => /^sb-.*-auth-token$/.test(k))) return true;
  if (typeof window !== 'undefined') {
    const authParamRe = /(?:^|[#?&])(access_token|refresh_token|code|error_description)=/;
    if (authParamRe.test(window.location.hash) || authParamRe.test(window.location.search)) {
      return true;
    }
  }
  return false;
}

export function authRedirectUrl(): string {
  return window.location.origin + window.location.pathname.replace(/\/index\.html$/, '/');
}
