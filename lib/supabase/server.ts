import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Creates a Supabase client for use in Server Components and Route Handlers.
 *
 * Session is maintained via HTTP cookies managed by Next.js middleware.
 * Uses the public anon key — authorization is enforced by PostgreSQL RLS.
 * The service-role key is NEVER used here.
 *
 * Must be awaited — cookies() is async in Next.js 15+:
 *   const supabase = await createClient()
 *
 * Usage in Server Components:
 *   const supabase = await createClient()
 *   const { data } = await supabase.from('teams').select('*')
 *
 * Usage in Route Handlers (app/api/[path]/route.ts):
 *   const supabase = await createClient()
 *   const { data: { user } } = await supabase.auth.getUser()
 */
function cleanSupabaseUrl(url?: string): string {
  if (!url) return "";
  return url.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // setAll was called from a Server Component (read-only context).
            // Session refresh is handled by middleware — this is safe to ignore.
          }
        },
      },
    },
  );
}
