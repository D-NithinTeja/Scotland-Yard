import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { UserManagementClient } from "./UserManagementClient";
import type { ProvisionedUser } from "@/components/admin/UserList";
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
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Navigation & Header with Sign Out */}
        <AdminPageHeader
          title="Volunteer & Staff Provisioning"
          description="Create individual staff accounts with role-based access control and live status."
          backHref="/admin/dashboard"
          backLabel="Back to Admin Dashboard"
        />

        <UserManagementClient
          initialUsers={initialUsers}
          stations={stations}
          currentUserId={currentUserId}
        />
      </div>
    </main>
  );
}
