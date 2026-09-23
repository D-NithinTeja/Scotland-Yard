"use client";

import { useState } from "react";
import Link from "next/link";
import type { OverrideType } from "@/lib/admin/applyOverride";

interface OverrideFormProps {
  initialTeamId?: string;
  onSuccess?: (auditId?: string) => void;
}

const STATIONS = [
  { code: "A1", name: "STEP" },
  { code: "A2", name: "Student Activity Centre (SAC)" },
  { code: "B1", name: "LHC-D" },
  { code: "B2", name: "New Sports Complex" },
  { code: "C1", name: "CSE Department" },
  { code: "C2", name: "Silver Jubilee Auditorium (SJA)" },
];

export function OverrideForm({ initialTeamId = "", onSuccess }: OverrideFormProps) {
  const [teamId, setTeamId] = useState(initialTeamId);
  const [overrideType, setOverrideType] = useState<OverrideType>("SET_STAGE");
  const [reason, setReason] = useState("");

  // Contextual payload states
  const [stage, setStage] = useState<number>(1);
  const [locationCode, setLocationCode] = useState<string>("A1");
  const [completionType, setCompletionType] = useState<"NORMAL" | "REMEDIAL">("NORMAL");
  const [assignmentId, setAssignmentId] = useState<string>("");
  const [position, setPosition] = useState<number>(1);
  const [memberName, setMemberName] = useState<string>("");
  const [memberRoll, setMemberRoll] = useState<string>("");

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [createdAuditId, setCreatedAuditId] = useState<string | null>(null);

  const isReasonValid = reason.trim().length >= 10;
  const isSubmitDisabled = !teamId.trim() || !isReasonValid || loading;

  function buildPayload() {
    switch (overrideType) {
      case "SET_STAGE":
        return { stage: Number(stage) };
      case "MARK_LOCATION_COMPLETE":
        return { location_code: locationCode, completion_type: completionType };
      case "REMOVE_LOCATION_COMPLETION":
        return { location_code: locationCode };
      case "CANCEL_REMEDIAL_ASSIGNMENT":
        return { assignment_id: assignmentId.trim() };
      case "CORRECT_TEAM_MEMBER":
        return {
          position: Number(position),
          name: memberName.trim(),
          roll: memberRoll.trim() || null,
        };
      default:
        return {};
    }
  }

  async function handleApplyOverride() {
    setLoading(true);
    setError(null);
    setSuccess(null);
    setConfirmOpen(false);

    try {
      const payload = buildPayload();
      const res = await fetch("/api/admin/overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_id: teamId.trim().toUpperCase(),
          override_type: overrideType,
          payload,
          reason: reason.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to apply override");
      }

      setSuccess(`Override '${overrideType}' applied successfully to Team ${teamId.toUpperCase()}!`);
      setCreatedAuditId(data.audit_id || null);
      if (onSuccess) {
        onSuccess(data.audit_id);
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-xs border border-gray-200 p-6 md:p-8 space-y-6">
      <div className="pb-6 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Super Admin State Override
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Perform administrative corrections when exceptional real-world conditions require manual intervention.
          </p>
        </div>
        {teamId && (
          <Link
            href={`/admin/teams/${teamId.toUpperCase()}/history`}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-200 text-blue-600 hover:bg-gray-50 transition-colors inline-flex items-center gap-1"
          >
            <span>📜</span> View Team History
          </Link>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-3"
        >
          <span className="font-bold text-red-600 shrink-0">!</span>
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="p-4 rounded-xl bg-green-50 border border-green-200 text-green-900 text-xs flex flex-col gap-2"
        >
          <div className="flex items-center gap-2 font-bold text-green-800">
            <span>✓</span>
            <span>{success}</span>
          </div>
          {createdAuditId && (
            <div className="pt-1">
              <Link
                href={`/admin/teams/${teamId.toUpperCase()}/history`}
                className="underline font-semibold text-green-950"
              >
                Inspect New Audit Log Entry →
              </Link>
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!isSubmitDisabled) setConfirmOpen(true);
        }}
        className="space-y-5"
      >
        {/* Team ID */}
        <div>
          <label
            htmlFor="override-team-id"
            className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1"
          >
            Target Team ID <span className="text-red-500">*</span>
          </label>
          <input
            id="override-team-id"
            type="text"
            required
            value={teamId}
            onChange={(e) => setTeamId(e.target.value.toUpperCase())}
            placeholder="e.g. W001, M015, D120"
            disabled={loading}
            className="w-full px-4 py-2.5 rounded-xl border border-gray-300 font-mono font-bold text-sm uppercase text-gray-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white"
          />
        </div>

        {/* Override Type Selection */}
        <div>
          <label
            htmlFor="override-type-select"
            className="block text-xs font-bold uppercase tracking-wider text-gray-700 mb-1"
          >
            Correction Action Type <span className="text-red-500">*</span>
          </label>
          <select
            id="override-type-select"
            value={overrideType}
            onChange={(e) => setOverrideType(e.target.value as OverrideType)}
            disabled={loading}
            className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white"
          >
            <option value="SET_STAGE">SET_STAGE — Change Team's Current Stage</option>
            <option value="MARK_LOCATION_COMPLETE">MARK_LOCATION_COMPLETE — Add Location Completion</option>
            <option value="REMOVE_LOCATION_COMPLETION">REMOVE_LOCATION_COMPLETION — Void Location Completion</option>
            <option value="CANCEL_REMEDIAL_ASSIGNMENT">CANCEL_REMEDIAL_ASSIGNMENT — Cancel Pending Remedial</option>
            <option value="CORRECT_TEAM_MEMBER">CORRECT_TEAM_MEMBER — Update Participant Name/Roll</option>
          </select>
        </div>

        {/* Contextual Input Section */}
        <div className="p-4 rounded-xl bg-purple-50/40 border border-purple-100 space-y-4">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-purple-900">
            Action Parameters ({overrideType})
          </span>

          {overrideType === "SET_STAGE" && (
            <div>
              <label
                htmlFor="override-stage-select"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Set Stage To:
              </label>
              <select
                id="override-stage-select"
                value={stage}
                onChange={(e) => setStage(Number(e.target.value))}
                disabled={loading}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
              >
                <option value={1}>Stage 1</option>
                <option value={2}>Stage 2</option>
                <option value={3}>Stage 3</option>
              </select>
            </div>
          )}

          {overrideType === "MARK_LOCATION_COMPLETE" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="override-location-select"
                  className="block text-xs font-semibold text-gray-700 mb-1"
                >
                  Location:
                </label>
                <select
                  id="override-location-select"
                  value={locationCode}
                  onChange={(e) => setLocationCode(e.target.value)}
                  disabled={loading}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  {STATIONS.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="override-comp-type"
                  className="block text-xs font-semibold text-gray-700 mb-1"
                >
                  Completion Type:
                </label>
                <select
                  id="override-comp-type"
                  value={completionType}
                  onChange={(e) => setCompletionType(e.target.value as any)}
                  disabled={loading}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  <option value="NORMAL">NORMAL Completion</option>
                  <option value="REMEDIAL">REMEDIAL Completion</option>
                </select>
              </div>
            </div>
          )}

          {overrideType === "REMOVE_LOCATION_COMPLETION" && (
            <div>
              <label
                htmlFor="override-remove-location"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Location to Void:
              </label>
              <select
                id="override-remove-location"
                value={locationCode}
                onChange={(e) => setLocationCode(e.target.value)}
                disabled={loading}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
              >
                {STATIONS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {overrideType === "CANCEL_REMEDIAL_ASSIGNMENT" && (
            <div>
              <label
                htmlFor="override-assignment-id"
                className="block text-xs font-semibold text-gray-700 mb-1"
              >
                Remedial Assignment UUID:
              </label>
              <input
                id="override-assignment-id"
                type="text"
                required
                value={assignmentId}
                onChange={(e) => setAssignmentId(e.target.value)}
                placeholder="Paste assignment UUID"
                disabled={loading}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 font-mono text-xs bg-white"
              />
            </div>
          )}

          {overrideType === "CORRECT_TEAM_MEMBER" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="override-member-pos"
                    className="block text-xs font-semibold text-gray-700 mb-1"
                  >
                    Participant #:
                  </label>
                  <select
                    id="override-member-pos"
                    value={position}
                    onChange={(e) => setPosition(Number(e.target.value))}
                    disabled={loading}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                  >
                    <option value={1}>Participant 1</option>
                    <option value={2}>Participant 2</option>
                    <option value={3}>Participant 3</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="override-member-name"
                    className="block text-xs font-semibold text-gray-700 mb-1"
                  >
                    Correct Full Name:
                  </label>
                  <input
                    id="override-member-name"
                    type="text"
                    required
                    value={memberName}
                    onChange={(e) => setMemberName(e.target.value)}
                    placeholder="Updated name"
                    disabled={loading}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="override-member-roll"
                    className="block text-xs font-semibold text-gray-700 mb-1"
                  >
                    Roll Number:
                  </label>
                  <input
                    id="override-member-roll"
                    type="text"
                    value={memberRoll}
                    onChange={(e) => setMemberRoll(e.target.value)}
                    placeholder="Optional roll"
                    disabled={loading}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mandatory Justification Reason */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="override-reason"
              className="block text-xs font-bold uppercase tracking-wider text-gray-700"
            >
              Mandatory Justification Reason <span className="text-red-500">*</span>
            </label>
            <span
              className={`text-[11px] font-mono font-semibold ${
                isReasonValid ? "text-emerald-700" : "text-amber-700"
              }`}
              data-testid="reason-char-count"
            >
              {reason.trim().length} / 10 characters minimum
            </span>
          </div>
          <textarea
            id="override-reason"
            rows={3}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why this manual override is necessary (e.g. volunteer device ran out of battery, station equipment issue, participant emergency)..."
            disabled={loading}
            className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-sm text-gray-900 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white"
          />
        </div>

        {/* Submit Button */}
        <div>
          <button
            type="submit"
            disabled={isSubmitDisabled}
            data-testid="submit-override-btn"
            className="w-full py-3 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm shadow-xs transition-colors focus:ring-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            Review &amp; Apply Override
          </button>
        </div>
      </form>

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-gray-200">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-lg shrink-0">
                ⚠
              </span>
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Confirm Manual Override
                </h3>
                <p className="text-xs text-gray-500">
                  This action bypasses standard game state rules and creates an immutable audit entry.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs space-y-1.5 font-mono">
              <div>
                <span className="text-gray-500">Target Team: </span>
                <span className="font-bold text-gray-900">{teamId.toUpperCase()}</span>
              </div>
              <div>
                <span className="text-gray-500">Action: </span>
                <span className="font-bold text-purple-700">{overrideType}</span>
              </div>
              <div>
                <span className="text-gray-500">Reason: </span>
                <span className="font-sans text-gray-800">{reason}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={loading}
                className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyOverride}
                disabled={loading}
                data-testid="confirm-apply-btn"
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5"
              >
                {loading ? "Applying..." : "Confirm & Commit Override"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
