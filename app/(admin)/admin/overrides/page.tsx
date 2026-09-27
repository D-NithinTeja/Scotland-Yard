import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { OverrideForm } from "@/components/admin/OverrideForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Super Admin Overrides — Scotland Yard Operations",
};

interface OverridesPageProps {
  searchParams: Promise<{ team_id?: string }>;
}

export default async function AdminOverridesPage({ searchParams }: OverridesPageProps) {
  const { team_id } = await searchParams;

  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Navigation & Header with Sign Out */}
        <AdminPageHeader
          title="Administrative State Overrides"
          description="Super Admin emergency control panel. Every override requires written justification and appends an immutable audit record."
          backHref="/admin/dashboard"
          backLabel="Back to Admin Dashboard"
          badge="EMERGENCY OVERRIDE"
        />

        <OverrideForm initialTeamId={team_id || ""} />
      </div>
    </main>
  );
}
