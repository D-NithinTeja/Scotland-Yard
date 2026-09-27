import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { TeamForm } from "@/components/admin/TeamForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create Team — Scotland Yard Operations",
};

export default function NewTeamPage() {
  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-3xl mx-auto space-y-6">
        <AdminPageHeader
          title="Add New Team"
          description="Register an individual team for the Scotland Yard competition."
          backHref="/admin/teams"
          backLabel="Back to Teams List"
        />

        <TeamForm mode="create" />
      </div>
    </main>
  );
}
