"use client";

import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import type { EligibilityStatus } from "@/lib/eligibility/checkEligibility";

export interface AuthorizationBadgeProps {
  status: EligibilityStatus;
}

export function AuthorizationBadge({ status }: AuthorizationBadgeProps) {
  if (status === "AUTHORIZED") {
    return (
      <span
        data-testid="authorization-badge"
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-green-100 text-green-900 border border-green-300"
      >
        <CheckCircle2 className="h-3.5 w-3.5 text-green-700 shrink-0" aria-hidden="true" />
        <span className="text-green-700 font-bold hidden">✓</span>
        <span>AUTHORIZED TO PLAY</span>
      </span>
    );
  }

  if (status === "AUTHORIZED_AS_REMEDIAL") {
    return (
      <span
        data-testid="authorization-badge"
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-950 border border-amber-300"
      >
        <AlertTriangle className="h-3.5 w-3.5 text-amber-700 shrink-0" aria-hidden="true" />
        <span className="text-amber-700 font-bold hidden">⚠</span>
        <span>AUTHORIZED — REMEDIAL VISIT</span>
      </span>
    );
  }

  return (
    <span
      data-testid="authorization-badge"
      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-red-900 border border-red-300"
    >
      <XCircle className="h-3.5 w-3.5 text-red-700 shrink-0" aria-hidden="true" />
      <span className="text-red-700 font-bold hidden">✗</span>
      <span>NOT AUTHORIZED</span>
    </span>
  );
}
