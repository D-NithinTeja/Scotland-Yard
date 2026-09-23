import Link from "next/link";
import { getProfile } from "@/lib/auth/getProfile";
import { logout } from "@/app/(auth)/login/actions";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Access Restricted — Scotland Yard Operations",
};

export const dynamic = "force-dynamic";

export default async function UnauthorizedPage() {
  const profile = await getProfile();

  let homePath = "/login";
  let roleLabel = "Unauthenticated";

  if (profile) {
    if (profile.role === "super_admin") {
      homePath = "/admin";
      roleLabel = "Super Admin";
    } else if (profile.role === "pavilion_operator") {
      homePath = "/pavilion";
      roleLabel = "Pavilion Operator";
    } else if (profile.role === "location_operator") {
      homePath = "/location";
      roleLabel = `Location Operator (${profile.assigned_station || "No Station"})`;
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8 w-full max-w-md text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-50 text-amber-600 mb-4 font-bold text-2xl">
          ⛔
        </div>

        <h1 className="text-xl font-bold text-gray-900 mb-2">
          Access Restricted
        </h1>

        <p className="text-sm text-gray-600 mb-6">
          You don&apos;t have access to this area. Your current role is:{" "}
          <span className="font-semibold text-gray-900">{roleLabel}</span>.
        </p>

        <div className="space-y-3">
          {profile ? (
            <Link
              href={homePath}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors inline-block"
            >
              Go to Your Assigned Portal
            </Link>
          ) : (
            <Link
              href="/login"
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors inline-block"
            >
              Sign In
            </Link>
          )}

          {profile && (
            <form action={logout}>
              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold text-sm transition-colors"
              >
                Sign out
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
