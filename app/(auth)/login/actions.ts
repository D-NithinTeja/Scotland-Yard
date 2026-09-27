"use server";

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export type LoginState = {
  error?: string;
};

/**
 * Authenticates a staff user with email and password.
 * On success, routes the user to their role-specific home page.
 * On failure, returns a generic "Invalid credentials" error.
 */
export async function login(
  _prevState: LoginState | undefined,
  formData: FormData
): Promise<LoginState> {
  const email = (formData.get("email") as string)?.trim();
  const password = formData.get("password") as string;

  if (!email || !password) {
    return { error: "Please enter both email and password." };
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    if (error) {
      console.error("Supabase signInWithPassword error:", error.message);
    }
    return { error: "Invalid credentials" };
  }

  // Determine user role from user_profiles to route to appropriate home page
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();

  const role = profile?.role;

  if (role === "super_admin") {
    redirect("/admin/dashboard");
  } else if (role === "pavilion_operator") {
    redirect("/pavilion");
  } else if (role === "location_operator") {
    redirect("/location");
  } else {
    await supabase.auth.signOut();
    return {
      error: `Authenticated as ${data.user.email}, but no role is assigned in user_profiles (User ID: ${data.user.id}). Please assign a role before logging in.`,
    };
  }
}

/**
 * Signs the user out of Supabase Auth and redirects to /login.
 */
export async function logout(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
