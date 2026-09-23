import { LoginForm } from "@/components/auth/LoginForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Staff Login — Scotland Yard Operations",
  description: "Staff login for Scotland Yard Round 1 Operations Application",
};

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-4 sm:p-6 text-foreground">
      <div className="w-full max-w-md">
        <LoginForm />
      </div>
    </main>
  );
}
