import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseTeamsCsv } from "@/lib/teams/parseTeamsCsv";

/**
 * POST /api/admin/teams/import
 * Accepts CSV upload, validates all rows before inserting, and returns summary or list of row-level errors.
 *
 * Requirements satisfied:
 *   - FR-010: Bulk team import via CSV
 *   - FR-011: Super admin auth requirement
 *   - FR-012, FR-013: All 3 participant names required per row
 *   - FR-014: Optional roll numbers
 *   - RULE-001: Team ID pattern ^[WMD][0-9]{3}$
 *   - RULE-002: Route derivation from team_id prefix
 *   - All-or-nothing: 0 rows inserted if any row fails validation or duplicates exist.
 */

async function authorizeSuperAdmin(supabase: any) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { authorized: false, status: 401, error: "Unauthorized" };
  }

  const { data: profile, error } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (error || !profile || profile.role !== "super_admin") {
    return {
      authorized: false,
      status: 403,
      error: "Forbidden: Super Admin access required",
    };
  }

  return { authorized: true, user };
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const auth = await authorizeSuperAdmin(supabase);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  // 1. Extract CSV string from multipart/form-data, json, or text/csv
  let csvContent = "";
  const contentType = request.headers.get("content-type") || "";

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (file && typeof file === "object" && "text" in file) {
        csvContent = await (file as Blob).text();
      } else if (typeof file === "string") {
        csvContent = file;
      } else {
        const rawCsv = formData.get("csv");
        if (typeof rawCsv === "string") {
          csvContent = rawCsv;
        }
      }
    } else if (contentType.includes("application/json")) {
      const body = await request.json();
      csvContent = body.csv || "";
    } else {
      csvContent = await request.text();
    }
  } catch (err: any) {
    return NextResponse.json(
      { error: "Failed to read request body: " + err.message, code: "BAD_REQUEST" },
      { status: 400 }
    );
  }

  if (!csvContent || !csvContent.trim()) {
    return NextResponse.json(
      {
        error: "No CSV content provided",
        code: "EMPTY_CSV",
        errors: [{ row: 0, field: "file", message: "CSV content is empty" }],
      },
      { status: 400 }
    );
  }

  // 2. Parse and validate CSV rows
  const parsed = parseTeamsCsv(csvContent);
  if (!parsed.valid || parsed.errors.length > 0) {
    return NextResponse.json(
      {
        error: "CSV validation failed",
        code: "CSV_VALIDATION_ERROR",
        errors: parsed.errors,
      },
      { status: 400 }
    );
  }

  // 3. Check for duplicates against existing DB teams
  const teamIds = parsed.teams.map((t) => t.team_id);
  const { data: existingTeams, error: checkError } = await supabase
    .from("teams")
    .select("team_id")
    .in("team_id", teamIds);

  if (checkError) {
    return NextResponse.json({ error: checkError.message }, { status: 500 });
  }

  if (existingTeams && existingTeams.length > 0) {
    const existingSet = new Set(existingTeams.map((t: any) => t.team_id));
    const duplicateErrors = parsed.teams
      .filter((t) => existingSet.has(t.team_id))
      .map((t) => ({
        row: t.row,
        field: "team_id",
        message: `Team ID '${t.team_id}' already exists in database`,
      }));

    return NextResponse.json(
      {
        error: "Import failed: duplicate teams already exist in database",
        code: "DUPLICATE_TEAMS_EXIST",
        errors: duplicateErrors,
      },
      { status: 400 }
    );
  }

  // 4. All-or-nothing: Insert all validated teams in bulk
  let insertClient = supabase;
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      insertClient = createAdminClient();
    }
  } catch {
    insertClient = supabase;
  }

  const rowsToInsert = parsed.teams.map(({ row, ...team }) => team);

  const { data: inserted, error: insertError } = await insertClient
    .from("teams")
    .insert(rowsToInsert)
    .select("team_id");

  if (insertError) {
    return NextResponse.json(
      { error: "Database insert failed: " + insertError.message },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      imported: inserted ? inserted.length : rowsToInsert.length,
      message: `Successfully imported ${rowsToInsert.length} teams`,
    },
    { status: 201 }
  );
}
