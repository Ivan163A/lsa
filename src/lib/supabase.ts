import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './constants';

export const supabase: SupabaseClient | null =
  SUPABASE_URL.includes('YOUR_') || SUPABASE_ANON_KEY.includes('YOUR_')
    ? null
    : createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export function authRedirectUrl(): string {
  return window.location.origin + window.location.pathname.replace(/\/index\.html$/, '/');
}
