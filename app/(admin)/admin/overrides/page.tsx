import Link from "next/link";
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
    <main className="min-h-screen bg-gray-50/60 p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <Link
            href="/admin"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 mb-2"
          >
            ← Back to Admin Dashboard
          </Link>
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">
            Administrative State Overrides
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Super Admin emergency control panel. Every override requires written justification and appends an immutable audit record.
          </p>
        </div>

        <OverrideForm initialTeamId={team_id || ""} />
      </div>
    </main>
  );
}
