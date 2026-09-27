import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UserManagementClient } from "./UserManagementClient";
import type { ProvisionedUser } from "@/components/admin/UserList";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Volunteer & Staff Management — Scotland Yard Operations",
};

export const dynamic = "force-dynamic";

export default async function UsersAdminPage() {
  let stations: { code: string; name: string }[] = [];
  let initialUsers: ProvisionedUser[] = [];
  let currentUserId: string | undefined = undefined;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Only load if authenticated
    if (user) {
      currentUserId = user.id;
      const admin = createAdminClient();

      const [locRes, profilesRes, usersRes] = await Promise.all([
        admin.from("locations").select("code, name").order("code"),
        admin
          .from("user_profiles")
          .select("*")
          .order("created_at", { ascending: false }),
        admin.auth.admin.listUsers(),
      ]);

      if (locRes.data) {
        stations = locRes.data;
      }

      const emailMap = new Map<string, string>();
      if (usersRes.data?.users) {
        for (const u of usersRes.data.users) {
          if (u.email) {
            emailMap.set(u.id, u.email);
          }
        }
      }

      if (profilesRes.data) {
        initialUsers = profilesRes.data.map((p) => ({
          id: p.id,
          email: emailMap.get(p.id) || "Unknown",
          role: p.role,
          assigned_station: p.assigned_station,
          created_at: p.created_at,
        }));
      }
    }
  } catch {
    // If not connected to live DB, fallback to empty defaults
  }

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Navigation & Header */}
        <div>
          <Link
            href="/admin/dashboard"
            className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Admin Dashboard
          </Link>
          <h1 className="text-xl font-bold tracking-tight">
            Volunteer &amp; Staff Provisioning
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Create individual staff accounts with role-based access control.
          </p>
        </div>

        <UserManagementClient
          initialUsers={initialUsers}
          stations={stations}
          currentUserId={currentUserId}
        />
      </div>
    </main>
  );
}
