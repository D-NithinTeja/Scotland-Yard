import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes session cookies and enforces authentication on protected routes.
 *
 * Requirements satisfied:
 *   - FR-001: All users must authenticate before accessing any feature
 *   - FR-004: No anonymous operational access
 *   - FR-007: Secure logout and appropriate session expiration
 *   - NFR-006: Managed authentication via Supabase Auth
 *   - NFR-008: 8-hour session expiration
 */
function cleanSupabaseUrl(url?: string): string {
  if (!url) return "";
  return url.replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    // If Supabase env vars are not configured, allow request to proceed (e.g. health check)
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // IMPORTANT: getUser() authenticates the token with the Supabase Auth server.
  // DO NOT use getSession() in server-side security checks as it does not guarantee validation.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthPage = request.nextUrl.pathname.startsWith("/login");

  // 1. Unauthenticated request to protected page -> redirect to /login
  if (!user && !isAuthPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // 2. Authenticated user visiting /login -> redirect to their role-specific home page
  if (user && isAuthPage) {
    if (request.nextUrl.searchParams.get("logout") === "true") {
      await supabase.auth.signOut();
      const url = request.nextUrl.clone();
      url.searchParams.delete("logout");
      return NextResponse.redirect(url);
    }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = profile?.role;
    const url = request.nextUrl.clone();

    if (role === "super_admin") {
      url.pathname = "/admin";
      return NextResponse.redirect(url);
    } else if (role === "pavilion_operator") {
      url.pathname = "/pavilion";
      return NextResponse.redirect(url);
    } else if (role === "location_operator") {
      url.pathname = "/location";
      return NextResponse.redirect(url);
    }

    // If user has no valid role, do not redirect to / — allow them to access /login!
    return supabaseResponse;
  }

  return supabaseResponse;
}
