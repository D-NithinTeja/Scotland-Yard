import { createBrowserClient } from '@supabase/ssr'

/**
 * Creates a Supabase client for use in Client Components ('use client').
 *
 * Uses only the public anon key — the service-role key is NEVER used here.
 * All data access is subject to PostgreSQL Row Level Security policies.
 *
 * Usage:
 *   const supabase = createClient()
 *   const { data } = await supabase.from('teams').select('*')
 */
function cleanSupabaseUrl(url?: string): string {
  if (!url) return "";
  return url.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

export function createClient() {
  return createBrowserClient(
    cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
