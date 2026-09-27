"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, AlertCircle, Shield } from "lucide-react";
import { login } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(login, undefined);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <Card className="w-full shadow-sm border-border bg-card">
      <CardHeader className="space-y-1.5 text-center pb-4 pt-6">
        {/* Compact collapsible branding */}
        <div className="mx-auto flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-primary/10 text-primary mb-1">
          <Shield className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
        </div>
        <CardTitle className="text-xl sm:text-2xl font-bold tracking-tight">
          Staff Portal
        </CardTitle>
        <CardDescription className="text-xs text-muted-foreground">
          Scotland Yard Operations · Staff Only
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 px-4 sm:px-6">
        {/* Error Alert */}
        {state?.error && (
          <Alert variant="destructive" aria-live="polite">
            <AlertCircle className="h-4 w-4" aria-hidden="true" />
            <AlertDescription className="font-medium text-xs">
              {state.error}
            </AlertDescription>
          </Alert>
        )}

        {/* Login Form */}
        <form action={formAction} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs font-semibold">
              Email address
            </Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              disabled={isPending}
              placeholder="operator@event.nitk.edu"
              className="h-12 text-sm px-3.5 rounded-lg border-input bg-background"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className="text-xs font-semibold">
                Password
              </Label>
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-2xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm px-1.5 py-1 cursor-pointer select-none"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Show</span>
                  </>
                )}
              </button>
            </div>
            <div className="relative">
              {/* Default credential type="password" */}
              <Input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                disabled={isPending}
                placeholder="••••••••••••"
                className="h-12 text-sm pr-12 px-3.5 rounded-lg border-input bg-background"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground h-10 w-10 flex items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              disabled={isPending}
              className="w-full h-12 text-sm font-bold tracking-wide rounded-lg cursor-pointer transition-transform active:scale-[0.99]"
            >
              {isPending ? (
                <>
                  <span
                    aria-hidden="true"
                    className="inline-block h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin motion-reduce:animate-none mr-2"
                  />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign in</span>
              )}
            </Button>
          </div>
        </form>
      </CardContent>

      <CardFooter className="flex flex-col text-center text-2xs text-muted-foreground border-t border-border pt-4 pb-5 px-4 sm:px-6">
        <p className="font-medium text-foreground/80">Restricted operational system.</p>
        <p className="mt-0.5 opacity-80">
          Accounts are provisioned by Super Admins. No public registration.
        </p>
      </CardFooter>
    </Card>
  );
}
