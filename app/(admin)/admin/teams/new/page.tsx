import Link from "next/link";
import { TeamForm } from "@/components/admin/TeamForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create Team — Scotland Yard Operations",
};

export default function NewTeamPage() {
  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <Link
            href="/admin/teams"
            className="text-sm font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 mb-2"
          >
            ← Back to Teams List
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Add New Team</h1>
          <p className="text-sm text-gray-500 mt-1">
            Register an individual team for the Scotland Yard competition.
          </p>
        </div>

        <TeamForm mode="create" />
      </div>
    </main>
  );
}
