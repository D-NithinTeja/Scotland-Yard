import Link from "next/link";
import { CsvImport } from "@/components/admin/CsvImport";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Import Teams CSV — Scotland Yard Operations",
};

export default function ImportTeamsPage() {
  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <Link
            href="/admin/teams"
            className="text-sm font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 mb-2"
          >
            ← Back to Teams List
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Import Teams from CSV</h1>
          <p className="text-sm text-gray-500 mt-1">
            Upload CSV files for bulk participant provisioning before the event commences.
          </p>
        </div>

        <CsvImport />
      </div>
    </main>
  );
}
