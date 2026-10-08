import Link from "next/link";
import { ArrowLeft, LogOut, Shield } from "lucide-react";
import { logout } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface AdminPageHeaderProps {
  title: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  badge?: string;
  showSignOut?: boolean;
  children?: React.ReactNode;
  className?: string;
}

export function AdminPageHeader({
  title,
  description,
  backHref = "/admin/dashboard",
  backLabel = "Back to Admin Dashboard",
  badge,
  showSignOut = true,
  children,
  className,
}: AdminPageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 sm:pb-6 border-b border-border/80",
        className
      )}
    >
      <div className="space-y-1.5 min-w-0">
        {backHref && (
          <div>
            <Link
              href={backHref}
              className="text-xs font-semibold text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 transition-colors group cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
              <span>{backLabel}</span>
            </Link>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
            {title}
          </h1>
          {badge && (
            <Badge variant="secondary" className="text-2xs font-mono font-bold uppercase tracking-wider">
              {badge}
            </Badge>
          )}
        </div>

        {description && (
          <p className="text-xs text-muted-foreground max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>

      {/* Actions & Sign Out Panel */}
      <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-center">
        {children}

        {showSignOut && (
          <form action={logout} className="hidden md:block">
            <Button
              type="submit"
              variant="outline"
              size="sm"
              className="h-8 px-3 text-xs font-semibold gap-1.5 text-slate-700 dark:text-slate-200 border-border hover:bg-muted/80 cursor-pointer shadow-2xs"
            >
              <LogOut className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
