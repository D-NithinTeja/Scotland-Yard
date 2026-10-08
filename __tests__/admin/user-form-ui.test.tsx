import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CreateUserForm } from "@/components/admin/CreateUserForm";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AppShell } from "@/components/navigation/AppShell";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  usePathname: () => "/admin/users",
}));

describe("CreateUserForm Provisional Temporary Password & Admin UI Cleanup", () => {
  it("renders provisional temporary password with a single eye visibility toggle", () => {
    const html = renderToStaticMarkup(<CreateUserForm />);

    expect(html).toContain("Provision New Volunteer Account");
    expect(html).toContain("Temporary password");
    // Single eye toggle with accessible label
    expect(html).toContain('aria-label="Show password"');
    // Input attributes per Vercel guidelines
    expect(html).toContain('placeholder="Minimum 6 characters…"');
    expect(html).toContain('spellCheck="false"');
    expect(html).toContain('autoComplete="new-password"');
  });

  it("hides AdminPageHeader Sign out button on mobile screens (hidden md:block)", () => {
    const html = renderToStaticMarkup(
      <AdminPageHeader title="Staff &amp; Volunteers" showSignOut={true} />
    );

    expect(html).toContain("Staff &amp; Volunteers");
    // Must have class hidden md:block on the sign out form to prevent extra mobile sign out
    expect(html).toContain('class="hidden md:block"');
  });

  it("does not render extra Sign out in AppShell mobile header", () => {
    const html = renderToStaticMarkup(
      <AppShell userRole="super_admin" userEmail="admin@scotlandyard.internal">
        <div>Admin Content</div>
      </AppShell>
    );

    // Mobile header tag should not contain a form with logout
    const headerMatch = html.match(/<header class="md:hidden[^>]*>([\s\S]*?)<\/header>/);
    expect(headerMatch).not.toBeNull();
    const mobileHeaderHtml = headerMatch![1];
    expect(mobileHeaderHtml).not.toContain("Sign out");
  });
});
