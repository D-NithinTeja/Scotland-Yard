import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live Operations Dashboard — Scotland Yard Admin",
};

export const dynamic = "force-dynamic";

export default function AdminPage() {
  redirect("/admin/dashboard");
}
