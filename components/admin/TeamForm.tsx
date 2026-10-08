"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { deriveRouteFromTeamId, TEAM_ID_REGEX } from "@/lib/teams/validateTeam";

interface TeamFormProps {
  mode: "create" | "edit";
  initialData?: {
    team_id: string;
    team_name?: string | null;
    captain_phone?: string | null;
    captain_email?: string | null;
    route: "WHITE" | "MILK" | "DARK";
    participant_1_name: string;
    participant_1_roll?: string | null;
    participant_2_name: string;
    participant_2_roll?: string | null;
    participant_3_name: string;
    participant_3_roll?: string | null;
  };
  onSuccess?: () => void;
}

export function TeamForm({ mode, initialData, onSuccess }: TeamFormProps) {
  const router = useRouter();

  const [teamId, setTeamId] = useState(initialData?.team_id || "");
  const [teamName, setTeamName] = useState(initialData?.team_name || "");
  const [captainPhone, setCaptainPhone] = useState(initialData?.captain_phone || "");
  const [captainEmail, setCaptainEmail] = useState(initialData?.captain_email || "");
  const [p1Name, setP1Name] = useState(initialData?.participant_1_name || "");
  const [p1Roll, setP1Roll] = useState(initialData?.participant_1_roll || "");
  const [p2Name, setP2Name] = useState(initialData?.participant_2_name || "");
  const [p2Roll, setP2Roll] = useState(initialData?.participant_2_roll || "");
  const [p3Name, setP3Name] = useState(initialData?.participant_3_name || "");
  const [p3Roll, setP3Roll] = useState(initialData?.participant_3_roll || "");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorsList, setErrorsList] = useState<string[]>([]);
  const [success, setSuccess] = useState<string | null>(null);

  const derivedRoute = deriveRouteFromTeamId(teamId);
  const isValidTeamIdFormat = TEAM_ID_REGEX.test(teamId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrorsList([]);
    setSuccess(null);

    // Client-side quick checks
    if (mode === "create") {
      if (!isValidTeamIdFormat) {
        setError(
          "Invalid Team ID format. Must match ^[WMD][0-9]{3}$ (e.g. W001, M015, D120)."
        );
        return;
      }
    }

    if (!p1Name.trim() || !p2Name.trim() || !p3Name.trim()) {
      setError("All 3 participant names are required.");
      return;
    }

    setLoading(true);

    try {
      const url =
        mode === "create"
          ? "/api/admin/teams"
          : `/api/admin/teams/${encodeURIComponent(initialData!.team_id)}`;

      const method = mode === "create" ? "POST" : "PUT";

      const payload =
        mode === "create"
          ? {
              team_id: teamId.trim().toUpperCase(),
              team_name: teamName.trim() || null,
              captain_phone: captainPhone.trim() || null,
              captain_email: captainEmail.trim() || null,
              participant_1_name: p1Name.trim(),
              participant_1_roll: p1Roll.trim() || null,
              participant_2_name: p2Name.trim(),
              participant_2_roll: p2Roll.trim() || null,
              participant_3_name: p3Name.trim(),
              participant_3_roll: p3Roll.trim() || null,
            }
          : {
              team_name: teamName.trim() || null,
              captain_phone: captainPhone.trim() || null,
              captain_email: captainEmail.trim() || null,
              participant_1_name: p1Name.trim(),
              participant_1_roll: p1Roll.trim() || null,
              participant_2_name: p2Name.trim(),
              participant_2_roll: p2Roll.trim() || null,
              participant_3_name: p3Name.trim(),
              participant_3_roll: p3Roll.trim() || null,
            };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.errors && Array.isArray(data.errors)) {
          setErrorsList(data.errors);
        }
        throw new Error(data.error || `Failed to ${mode} team`);
      }

      setSuccess(
        mode === "create"
          ? `Team ${data.team?.team_id || teamId} created successfully!`
          : `Team ${initialData!.team_id} updated successfully!`
      );

      if (onSuccess) {
        onSuccess();
      } else {
        setTimeout(() => {
          router.push("/admin/teams");
          router.refresh();
        }, 1200);
      }
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 md:p-8">
      <div className="flex items-center justify-between pb-6 border-b border-gray-100">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            {mode === "create" ? "Create New Team" : `Edit Team ${initialData?.team_id}`}
          </h2>
          <p className="text-sm text-gray-500 mt-1">
            {mode === "create"
              ? "Register a team with 3 participants and assign to a designated route."
              : "Update participant details. Team ID and route are immutable."}
          </p>
        </div>
        <Link
          href="/admin/teams"
          className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
        >
          Cancel
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-3"
        >
          <span className="font-bold text-red-600 shrink-0">!</span>
          <div className="space-y-1">
            <p className="font-semibold">{error}</p>
            {errorsList.length > 0 && (
              <ul className="list-disc list-inside text-xs space-y-0.5 mt-1 text-red-700">
                {errorsList.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mt-6 p-4 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm flex items-start gap-3"
        >
          <span className="font-bold text-green-600 shrink-0">✓</span>
          <p className="font-semibold">{success}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-6">
        {/* Team ID & Derived Route Section */}
        <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="team-id-input"
                className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1"
              >
                Team ID {mode === "create" && <span className="text-red-500">*</span>}
              </label>
              {mode === "create" ? (
                <>
                  <input
                    id="team-id-input"
                    type="text"
                    required
                    maxLength={4}
                    value={teamId}
                    onChange={(e) => setTeamId(e.target.value.toUpperCase())}
                    placeholder="e.g. W001, M015, D120"
                    disabled={loading}
                    className="w-full px-4 py-2 rounded-lg border border-gray-300 font-mono uppercase font-bold text-gray-900 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    Format: W (White), M (Milk), or D (Dark) followed by 3 digits (RULE-001).
                  </p>
                </>
              ) : (
                <div className="px-4 py-2 rounded-lg bg-gray-200/80 border border-gray-300 font-mono font-bold text-gray-800 text-sm">
                  {initialData?.team_id}
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1">
                Assigned Route
              </span>
              <div className="h-10 flex items-center">
                {mode === "create" ? (
                  derivedRoute ? (
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${
                        derivedRoute === "WHITE"
                          ? "bg-slate-200 text-slate-900 border border-slate-300"
                          : derivedRoute === "MILK"
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : "bg-neutral-800 text-white border border-neutral-700"
                      }`}
                    >
                      {derivedRoute} ROUTE (Auto-derived from prefix)
                    </span>
                  ) : (
                    <span className="text-xs text-gray-400 italic">
                      Enter prefix W, M, or D to derive route
                    </span>
                  )
                ) : (
                  <span
                    className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${
                      initialData?.route === "WHITE"
                        ? "bg-slate-200 text-slate-900 border border-slate-300"
                        : initialData?.route === "MILK"
                        ? "bg-amber-100 text-amber-900 border border-amber-300"
                        : "bg-neutral-800 text-white border border-neutral-700"
                    }`}
                  >
                    {initialData?.route} ROUTE (Immutable)
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Team Name */}
        <div className="p-4 rounded-xl border border-gray-200 space-y-3 bg-white">
          <label
            htmlFor="team-name-input"
            className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1"
          >
            Team Name (Optional)
          </label>
          <input
            id="team-name-input"
            type="text"
            disabled={loading}
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="e.g. Baker Street Irregulars"
            className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          />
          <p className="text-[11px] text-gray-500">
            A friendly human-readable name shown on the dashboard and operator stations.
          </p>
        </div>

        {/* Team Captain Contact (Super Admin Only) */}
        <div className="p-4 rounded-xl border border-gray-200 space-y-3 bg-white">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-purple-700">
              Team Captain Contact (Admin Only)
            </h3>
            <span className="text-[11px] text-gray-400 font-medium">
              Hidden from Station Operators
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="captain-phone-input"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Captain Phone Number
              </label>
              <input
                id="captain-phone-input"
                type="tel"
                inputMode="tel"
                disabled={loading}
                value={captainPhone}
                onChange={(e) => setCaptainPhone(e.target.value)}
                placeholder="e.g. +91 98765 43210"
                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 font-mono"
              />
            </div>
            <div>
              <label
                htmlFor="captain-email-input"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Captain Email Address
              </label>
              <input
                id="captain-email-input"
                type="email"
                inputMode="email"
                spellCheck={false}
                disabled={loading}
                value={captainEmail}
                onChange={(e) => setCaptainEmail(e.target.value)}
                placeholder="e.g. captain@event.nitk.edu"
                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Participant 1 */}
        <div className="p-4 rounded-xl border border-gray-200 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Participant 1 (Required)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="p1-name"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                id="p1-name"
                type="text"
                required
                disabled={loading}
                value={p1Name}
                onChange={(e) => setP1Name(e.target.value)}
                placeholder="e.g. Alice Smith"
                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label
                htmlFor="p1-roll"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Roll Number (Optional)
              </label>
              <input
                id="p1-roll"
                type="text"
                disabled={loading}
                value={p1Roll}
                onChange={(e) => setP1Roll(e.target.value)}
                placeholder="e.g. 211CS101"
                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Participant 2 */}
        <div className="p-4 rounded-xl border border-gray-200 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Participant 2 (Required)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="p2-name"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                id="p2-name"
                type="text"
                required
                disabled={loading}
                value={p2Name}
                onChange={(e) => setP2Name(e.target.value)}
                placeholder="e.g. Bob Jones"
                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label
                htmlFor="p2-roll"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Roll Number (Optional)
              </label>
              <input
                id="p2-roll"
                type="text"
                disabled={loading}
                value={p2Roll}
                onChange={(e) => setP2Roll(e.target.value)}
                placeholder="e.g. 211CS102"
                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Participant 3 */}
        <div className="p-4 rounded-xl border border-gray-200 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Participant 3 (Required)
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="p3-name"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Full Name <span className="text-red-500">*</span>
              </label>
              <input
                id="p3-name"
                type="text"
                required
                disabled={loading}
                value={p3Name}
                onChange={(e) => setP3Name(e.target.value)}
                placeholder="e.g. Charlie Brown"
                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label
                htmlFor="p3-roll"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Roll Number (Optional)
              </label>
              <input
                id="p3-roll"
                type="text"
                disabled={loading}
                value={p3Roll}
                onChange={(e) => setP3Roll(e.target.value)}
                placeholder="e.g. 211CS103"
                className="w-full px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Submit Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Saving team...</span>
              </>
            ) : (
              <span>{mode === "create" ? "Create Team" : "Update Participant Details"}</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
