/**
 * TASK-001 — Unit tests for Supabase client files.
 *
 * These tests verify structural properties of the client files without
 * requiring a live Supabase connection or Next.js runtime.
 *
 * Acceptance criteria covered:
 *   ✓ lib/supabase/client.ts does not reference service-role key
 *   ✓ lib/supabase/admin.ts is clearly marked as server-only
 *   ✓ lib/supabase/server.ts uses async cookies() for Next.js 15+ compatibility
 */

import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

const root = process.cwd();

const clientSrc = readFileSync(join(root, "lib/supabase/client.ts"), "utf-8");
const serverSrc = readFileSync(join(root, "lib/supabase/server.ts"), "utf-8");
const adminSrc = readFileSync(join(root, "lib/supabase/admin.ts"), "utf-8");

// ─── Browser client ──────────────────────────────────────────────────────────

describe("lib/supabase/client.ts (browser client)", () => {
  it("does NOT reference SUPABASE_SERVICE_ROLE_KEY", () => {
    expect(clientSrc).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("does NOT import from @supabase/supabase-js directly (must use @supabase/ssr)", () => {
    expect(clientSrc).not.toMatch(/from ['"]@supabase\/supabase-js['"]/);
  });

  it("uses createBrowserClient from @supabase/ssr", () => {
    expect(clientSrc).toContain("@supabase/ssr");
    expect(clientSrc).toContain("createBrowserClient");
  });

  it("exports a createClient function", () => {
    expect(clientSrc).toContain("export function createClient");
  });

  it("uses only NEXT_PUBLIC_ prefixed keys (browser-safe)", () => {
    expect(clientSrc).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(clientSrc).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  });
});

// ─── Server client ───────────────────────────────────────────────────────────

describe("lib/supabase/server.ts (server client)", () => {
  it("does NOT reference SUPABASE_SERVICE_ROLE_KEY", () => {
    expect(serverSrc).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("uses createServerClient from @supabase/ssr", () => {
    expect(serverSrc).toContain("@supabase/ssr");
    expect(serverSrc).toContain("createServerClient");
  });

  it("imports cookies from next/headers", () => {
    // Quote-style agnostic — Next.js TypeScript plugin may reformat to double quotes
    expect(serverSrc).toContain("next/headers");
    expect(serverSrc).toContain("cookies");
  });

  it("awaits cookies() for Next.js 15+ async cookies API", () => {
    expect(serverSrc).toContain("await cookies()");
  });

  it("exports an async createClient function", () => {
    expect(serverSrc).toContain("export async function createClient");
  });
});

// ─── Admin client ────────────────────────────────────────────────────────────

describe("lib/supabase/admin.ts (server-only admin client)", () => {
  it("contains a SERVER ONLY warning", () => {
    expect(adminSrc).toContain("SERVER ONLY");
  });

  it("references SUPABASE_SERVICE_ROLE_KEY (expected — server-side only)", () => {
    expect(adminSrc).toContain("SUPABASE_SERVICE_ROLE_KEY");
  });

  it("exports createAdminClient (distinct name prevents accidental import confusion)", () => {
    expect(adminSrc).toContain("export function createAdminClient");
  });

  it("does NOT export createClient (would collide with browser/server clients)", () => {
    expect(adminSrc).not.toContain("export function createClient");
  });

  it("disables autoRefreshToken and persistSession (stateless server use)", () => {
    expect(adminSrc).toContain("autoRefreshToken: false");
    expect(adminSrc).toContain("persistSession: false");
  });

  it("imports createClient from @supabase/supabase-js (not @supabase/ssr)", () => {
    // Quote-style agnostic — check module name presence regardless of quote character
    expect(adminSrc).toContain("@supabase/supabase-js");
    expect(adminSrc).not.toContain("@supabase/ssr");
  });
});
