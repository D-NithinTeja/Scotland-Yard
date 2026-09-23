// ─── SERVER ONLY ──────────────────────────────────────────────────────────────
//
// NEVER import this file in:
//   ✗ Client Components  ('use client' files)
//   ✗ Server Components  (app/**/*.tsx that render UI)
//
// ONLY import in:
//   ✓ Route Handlers     (app/api/**/route.ts)
//
// The service-role key bypasses ALL Row Level Security policies.
// Exposing it to the browser is a critical security vulnerability.
//
// ──────────────────────────────────────────────────────────────────────────────

import { createClient } from "@supabase/supabase-js";

/**
 * Creates a Supabase admin client using the service-role key.
 *
 * Bypasses Row Level Security — use only for privileged server-side operations
 * such as account provisioning, bulk imports, and administrative overrides.
 *
 * The returned client has no concept of an active user session.
 * Always validate the caller's role in the Route Handler before using this client.
 *
 * Usage (in Route Handler files — app/api/[path]/route.ts — only):
 *   const supabase = createAdminClient()
 *   const { data, error } = await supabase.from('teams').insert(rows)
 */
function cleanSupabaseUrl(url?: string): string {
  if (!url) return "";
  return url.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

export function createAdminClient() {
  return createClient(
    cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        // Disable auto token refresh — this client is stateless and server-only
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  );
}
