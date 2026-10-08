"use client";

import { useState } from "react";
import Link from "next/link";

interface CsvRowError {
  row: number;
  field: string;
  message: string;
}

const CSV_TEMPLATE =
  `team_id,team_name,captain_phone,captain_email,participant_1_name,participant_1_roll,participant_2_name,participant_2_roll,participant_3_name,participant_3_roll\n` +
  `W001,Baker Street Irregulars,+91 98765 01001,alice@event.nitk.edu,Alice Smith,211CS101,Bob Jones,211CS102,Charlie Brown,211CS103\n` +
  `M002,The Sleuths,+91 98765 01002,diana@event.nitk.edu,Diana Prince,,Edward Norton,211EC105,Fiona Gallagher,\n` +
  `D003,Midnight Enigma,+91 98765 01003,george@event.nitk.edu,George Clark,211ME107,Hannah Abbott,,Ian Wright,211EE109\n`;

export function CsvImport() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<CsvRowError[]>([]);
  const [successCount, setSuccessCount] = useState<number | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    setErrorBanner(null);
    setRowErrors([]);
    setSuccessCount(null);
  }

  function handleDownloadTemplate() {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "scotland_yard_teams_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;

    setLoading(true);
    setErrorBanner(null);
    setRowErrors([]);
    setSuccessCount(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/teams/import", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.errors && Array.isArray(data.errors)) {
          setRowErrors(data.errors);
        }
        throw new Error(
          data.error ||
            "CSV import aborted due to validation errors. 0 teams were imported."
        );
      }

      setSuccessCount(data.imported || 0);
      setFile(null);
    } catch (err: any) {
      setErrorBanner(err.message || "An unexpected error occurred during import");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 md:p-8 space-y-6">
      {/* Header and Template Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-gray-100 gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Bulk Team CSV Import</h2>
          <p className="text-sm text-gray-500 mt-1">
            Import up to 120+ teams at once. Enforces atomic all-or-nothing validation.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700 transition-colors shadow-xs"
          >
            <span>↓</span> Download CSV Template
          </button>
          <Link
            href="/admin/teams"
            className="inline-flex items-center px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
          >
            View Teams
          </Link>
        </div>
      </div>

      {/* Domain Rules & Guidelines Notice */}
      <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900 space-y-1.5">
        <p className="font-bold text-blue-950">CSV Import Requirements:</p>
        <ul className="list-disc list-inside space-y-1 text-blue-800">
          <li>
            Header columns:{" "}
            <code className="bg-blue-100/70 px-1 py-0.5 rounded font-mono">
              team_id, team_name, captain_phone, captain_email, participant_1_name, participant_1_roll, participant_2_name, participant_2_roll, participant_3_name, participant_3_roll
            </code>
          </li>
          <li>
            <strong>Team Name, Captain Phone &amp; Email:</strong> Optional fields for human-readable dashboard displays and direct Super Admin contact.
          </li>
          <li>
            Team ID format: <code className="font-mono font-bold">^[WMD][0-9]&#123;3&#125;$</code> (e.g. W001, M015, D120).
          </li>
          <li>
            Prefix automatically determines route: <strong>W</strong> → White, <strong>M</strong> → Milk, <strong>D</strong> → Dark.
          </li>
          <li>
            All 3 participant names are strictly required for every row.
          </li>
          <li>
            <strong>All-or-Nothing Atomic Import:</strong> If even one row has an error or duplicate, zero teams are written to the database.
          </li>
        </ul>
      </div>

      {/* Success Banner */}
      {successCount !== null && (
        <div
          role="status"
          className="p-5 rounded-xl bg-green-50 border border-green-200 text-green-900 space-y-2"
        >
          <div className="flex items-center gap-2 font-bold text-base text-green-800">
            <span className="w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center text-xs">
              ✓
            </span>
            Import Complete!
          </div>
          <p className="text-sm text-green-800">
            Successfully imported <strong>{successCount} teams</strong> into the database. All teams are initialized at Stage 1.
          </p>
          <div className="pt-2">
            <Link
              href="/admin/teams"
              className="inline-flex items-center px-4 py-2 rounded-lg bg-green-700 hover:bg-green-800 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              Go to Teams List →
            </Link>
          </div>
        </div>
      )}

      {/* Error Alert Banner & Detailed Error List */}
      {errorBanner && (
        <div
          role="alert"
          className="p-5 rounded-xl bg-red-50 border border-red-200 text-red-900 space-y-3"
        >
          <div className="flex items-center gap-2 font-bold text-red-800">
            <span className="w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center text-xs font-mono">
              !
            </span>
            Import Aborted: 0 Teams Imported
          </div>
          <p className="text-sm text-red-800">{errorBanner}</p>

          {rowErrors.length > 0 && (
            <div className="mt-3 overflow-x-auto border border-red-200 rounded-lg bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-red-50/80 text-red-800 font-bold border-b border-red-200">
                  <tr>
                    <th className="py-2.5 px-4 w-20">Row</th>
                    <th className="py-2.5 px-4 w-36">Field</th>
                    <th className="py-2.5 px-4">Error Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-red-100 text-red-950 font-mono">
                  {rowErrors.map((err, i) => (
                    <tr key={i} className="hover:bg-red-50/40">
                      <td className="py-2.5 px-4 font-bold">{err.row > 0 ? `Row ${err.row}` : "File"}</td>
                      <td className="py-2.5 px-4 text-red-700">{err.field}</td>
                      <td className="py-2.5 px-4 font-sans">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Upload Form */}
      <form onSubmit={handleUpload} className="space-y-4">
        <div>
          <label
            htmlFor="csv-file-input"
            className="block text-sm font-semibold text-gray-800 mb-2"
          >
            Select CSV File
          </label>
          <div className="flex items-center gap-3">
            <input
              id="csv-file-input"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              disabled={loading}
              className="block w-full text-sm text-gray-500
                file:mr-4 file:py-2.5 file:px-4
                file:rounded-xl file:border-0
                file:text-xs file:font-semibold
                file:bg-blue-50 file:text-blue-700
                hover:file:bg-blue-100
                cursor-pointer border border-gray-300 rounded-xl p-2 bg-gray-50/50"
            />
          </div>
          {file && (
            <p className="text-xs text-gray-500 mt-2">
              Selected: <strong className="text-gray-800">{file.name}</strong> ({(file.size / 1024).toFixed(1)} KB)
            </p>
          )}
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={!file || loading}
            className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Validating & Importing Teams...</span>
              </>
            ) : (
              <span>Upload & Import Teams</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
