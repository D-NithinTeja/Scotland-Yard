/**
 * Scotland Yard — Database Reset & Operational Data Cleaner Script
 *
 * Usage:
 *   node scripts/reset-db.mjs               # Clears operational data & re-seeds base config
 *   node scripts/reset-db.mjs --with-teams  # Clears operational data, re-seeds config & adds demo teams
 *
 * Note: To completely drop and recreate all tables/schemas/functions/RLS,
 * copy and run `supabase/reset_and_seed.sql` in your Supabase SQL Editor.
 */

import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

// 1. Load environment variables from .env.local or .env
function loadEnv() {
  const envFiles = [".env.local", ".env"];
  const envVars = {};

  for (const file of envFiles) {
    const fullPath = path.resolve(process.cwd(), file);
    if (fs.existsSync(fullPath)) {
      const content = fs.readFileSync(fullPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const [key, ...values] = trimmed.split("=");
        if (key && values.length) {
          envVars[key.trim()] = values.join("=").trim().replace(/^["']|["']$/g, "");
        }
      }
    }
  }
  return envVars;
}

const env = { ...process.env, ...loadEnv() };
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error("❌ Error: Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const withTeams = process.argv.includes("--with-teams") || process.argv.includes("--demo");

async function main() {
  console.log("=================================================");
  console.log("⚡ Scotland Yard Database Operational Reset");
  console.log(`🎯 Target URL: ${supabaseUrl}`);
  console.log("=================================================\n");

  try {
    // 1. Wipe Operational Tables
    console.log("🧹 1/3 Cleaning operational and event tables...");
    
    // In dependency order
    const operationalTables = [
      "audit_log",
      "anomaly_flags",
      "card_replacements",
      "stage_transitions",
      "remedial_assignments",
      "location_completions",
      "game_attempts",
      "teams",
    ];

    for (const table of operationalTables) {
      const { error } = await supabase
        .from(table)
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000"); // Delete all rows
      
      if (error) {
        console.warn(`   ⚠️ Warning clearing table ${table}:`, error.message);
      } else {
        console.log(`   ✓ Cleared table: ${table}`);
      }
    }

    // 2. Ensure Base Configuration is Seeded
    console.log("\n🌱 2/3 Verifying configuration seed data...");

    const locations = [
      { code: "A1", name: "STEP", active: true },
      { code: "A2", name: "Student Activity Centre (SAC)", active: true },
      { code: "B1", name: "LHC-D", active: true },
      { code: "B2", name: "New Sports Complex", active: true },
      { code: "C1", name: "CSE Department", active: true },
      { code: "C2", name: "Silver Jubilee Auditorium (SJA)", active: true },
    ];

    const { error: locErr } = await supabase
      .from("locations")
      .upsert(locations, { onConflict: "code" });
    if (locErr) console.warn("   ⚠️ Error upserting locations:", locErr.message);
    else console.log("   ✓ Locations (6 stations) verified.");

    const routeStages = [
      { route: "WHITE", stage_number: 1, location_1: "A1", location_2: "A2" },
      { route: "WHITE", stage_number: 2, location_1: "B1", location_2: "B2" },
      { route: "WHITE", stage_number: 3, location_1: "C1", location_2: "C2" },
      { route: "MILK", stage_number: 1, location_1: "B1", location_2: "B2" },
      { route: "MILK", stage_number: 2, location_1: "C1", location_2: "C2" },
      { route: "MILK", stage_number: 3, location_1: "A1", location_2: "A2" },
      { route: "DARK", stage_number: 1, location_1: "C1", location_2: "C2" },
      { route: "DARK", stage_number: 2, location_1: "A1", location_2: "A2" },
      { route: "DARK", stage_number: 3, location_1: "B1", location_2: "B2" },
    ];

    const { error: routeErr } = await supabase
      .from("route_stages")
      .upsert(routeStages, { onConflict: "route,stage_number" });
    if (routeErr) console.warn("   ⚠️ Error upserting route_stages:", routeErr.message);
    else console.log("   ✓ Route Stages (WHITE, MILK, DARK) verified.");

    const remedialMappings = [
      { route: "WHITE", failed_location: "B1", remedial_location: "A1" },
      { route: "WHITE", failed_location: "B2", remedial_location: "A2" },
      { route: "WHITE", failed_location: "C1", remedial_location: "B1" },
      { route: "WHITE", failed_location: "C2", remedial_location: "B2" },
      { route: "MILK", failed_location: "C1", remedial_location: "B1" },
      { route: "MILK", failed_location: "C2", remedial_location: "B2" },
      { route: "MILK", failed_location: "A1", remedial_location: "C1" },
      { route: "MILK", failed_location: "A2", remedial_location: "C2" },
      { route: "DARK", failed_location: "A1", remedial_location: "C1" },
      { route: "DARK", failed_location: "A2", remedial_location: "C2" },
      { route: "DARK", failed_location: "B1", remedial_location: "A1" },
      { route: "DARK", failed_location: "B2", remedial_location: "A2" },
    ];

    const { error: remErr } = await supabase
      .from("remedial_mappings")
      .upsert(remedialMappings, { onConflict: "route,failed_location" });
    if (remErr) console.warn("   ⚠️ Error upserting remedial_mappings:", remErr.message);
    else console.log("   ✓ Remedial Mappings (12 deterministic rules) verified.");

    // 3. Optional Demo Teams
    if (withTeams) {
      console.log("\n👥 3/3 Seeding demo teams for testing...");
      const demoTeams = [
        {
          team_id: "W001",
          team_name: "The Sleuths",
          captain_phone: "+91 98765 43210",
          captain_email: "alice@example.com",
          route: "WHITE",
          current_stage: 1,
          participant_1_name: "Alice Baker",
          participant_1_roll: "211CS001",
          participant_2_name: "Bob Clark",
          participant_2_roll: "211CS002",
          participant_3_name: "Charlie Davis",
          participant_3_roll: "211CS003",
        },
        {
          team_id: "W002",
          team_name: "Baker Street Irregulars",
          captain_phone: "+91 98765 43211",
          captain_email: "david@example.com",
          route: "WHITE",
          current_stage: 1,
          participant_1_name: "David Evans",
          participant_1_roll: "211EC010",
          participant_2_name: "Emma Foster",
          participant_2_roll: "211EC011",
          participant_3_name: "Frank Green",
          participant_3_roll: "211EC012",
        },
        {
          team_id: "M001",
          team_name: "Yard Detectives",
          captain_phone: "+91 98765 43212",
          captain_email: "grace@example.com",
          route: "MILK",
          current_stage: 1,
          participant_1_name: "Grace Hall",
          participant_1_roll: "211ME020",
          participant_2_name: "Harry Irwin",
          participant_2_roll: "211ME021",
          participant_3_name: "Isla Jones",
          participant_3_roll: "211ME022",
        },
        {
          team_id: "D001",
          team_name: "Midnight Enigmas",
          captain_phone: "+91 98765 43213",
          captain_email: "jack@example.com",
          route: "DARK",
          current_stage: 1,
          participant_1_name: "Jack King",
          participant_1_roll: "211EE030",
          participant_2_name: "Karen Lewis",
          participant_2_roll: "211EE031",
          participant_3_name: "Liam Moore",
          participant_3_roll: "211EE032",
        },
      ];

      const { error: teamErr } = await supabase.from("teams").upsert(demoTeams, { onConflict: "team_id" });
      if (teamErr) console.warn("   ⚠️ Error seeding demo teams:", teamErr.message);
      else console.log(`   ✓ Seeded ${demoTeams.length} demo teams (W001, W002, M001, D001).`);
    } else {
      console.log("\nℹ️ 3/3 Skipped demo teams (use `--with-teams` to include demo teams).");
    }

    console.log("\n=================================================");
    console.log("🎉 Database Operational Reset Complete!");
    console.log("=================================================");
    console.log("💡 Tip: For a complete DDL schema reset (tables, RLS, functions):");
    console.log("   Open Supabase SQL Editor and run `supabase/reset_and_seed.sql`.\n");
  } catch (err) {
    console.error("❌ Unexpected error resetting database:", err);
    process.exit(1);
  }
}

main();
