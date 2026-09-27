import { LoginForm } from "@/components/auth/LoginForm";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Staff Login — Scotland Yard Operations",
  description: "Staff login for Scotland Yard Round 1 Operations Application",
};

export default function LoginPage() {
  return (
    <main className="min-h-dvh w-full flex flex-col justify-center items-center bg-background px-4 py-6 sm:p-6 overflow-y-auto text-foreground relative">
      {/* Subtle ambient operations glow */}
      <div 
        aria-hidden="true" 
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-background to-background"
      />
      <div className="w-full max-w-sm my-auto relative z-10">
        <LoginForm />
      </div>
    </main>
  );
}
