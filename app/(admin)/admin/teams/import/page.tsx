import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { CsvImport } from "@/components/admin/CsvImport";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Import Teams CSV — Scotland Yard Operations",
};

export default function ImportTeamsPage() {
  return (
    <main className="min-h-screen bg-background p-4 sm:p-6 lg:p-8 text-foreground">
      <div className="max-w-4xl mx-auto space-y-6">
        <AdminPageHeader
          title="Import Teams from CSV"
          description="Upload CSV files for bulk participant provisioning before the event commences."
          backHref="/admin/teams"
          backLabel="Back to Teams List"
        />

        <CsvImport />
      </div>
    </main>
  );
}
