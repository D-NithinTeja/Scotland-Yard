"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Check, X, Loader2, AlertCircle } from "lucide-react";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export interface StationSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentStation: LocationCode | null;
  onStationSwitched?: (newStation: LocationCode) => void;
}

export function StationSwitcherModal({
  isOpen,
  onClose,
  currentStation,
  onStationSwitched,
}: StationSwitcherModalProps) {
  const router = useRouter();
  const [switchingTo, setSwitchingTo] = useState<LocationCode | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSelectStation(code: LocationCode) {
    if (code === currentStation) {
      onClose();
      return;
    }

    setSwitchingTo(code);
    setError(null);

    try {
      const res = await fetch("/api/location/switch-station", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ station: code }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to switch station");
      }

      if (onStationSwitched) {
        onStationSwitched(code);
      }
      onClose();
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Failed to switch station. Please retry.");
    } finally {
      setSwitchingTo(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="switch-station-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in-0 duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget && !switchingTo) onClose();
      }}
    >
      <div className="w-full max-w-md bg-card border-t sm:border border-border rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-200">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between bg-muted/30">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="switch-station-modal-title" className="text-sm font-bold text-foreground uppercase tracking-wide">
              Select Operating Station
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(switchingTo)}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer transition-colors"
            aria-label="Close"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-3 overflow-y-auto">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertDescription className="text-xs font-medium">{error}</AlertDescription>
            </Alert>
          )}

          <p className="text-xs text-muted-foreground px-1">
            Tap a station to switch your active operating terminal:
          </p>

          <div className="grid grid-cols-1 gap-2">
            {ALL_LOCATIONS.map((code) => {
              const name = LOCATION_NAMES[code] || code;
              const isCurrent = currentStation === code;
              const isSwitching = switchingTo === code;

              return (
                <button
                  key={code}
                  type="button"
                  disabled={Boolean(switchingTo)}
                  onClick={() => handleSelectStation(code)}
                  data-testid={`select-station-${code}`}
                  className={cn(
                    "flex items-center justify-between p-3.5 rounded-xl border text-left transition-all min-h-[52px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    isCurrent
                      ? "border-primary bg-primary/10 text-primary font-bold shadow-2xs"
                      : "border-border bg-card hover:bg-muted/60 text-foreground active:scale-[0.99]",
                    Boolean(switchingTo) && !isSwitching && "opacity-50"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-base font-bold bg-muted px-2.5 py-1 rounded-md border border-border">
                      {code}
                    </span>
                    <div>
                      <p className="text-xs font-semibold leading-tight text-foreground">
                        {name}
                      </p>
                      <p className="text-2xs text-muted-foreground mt-0.5">
                        {code.startsWith("A")
                          ? "Stage 1 (White) · Stage 3 (Milk) · Stage 2 (Dark)"
                          : code.startsWith("B")
                          ? "Stage 2 (White) · Stage 1 (Milk) · Stage 3 (Dark)"
                          : "Stage 3 (White) · Stage 2 (Milk) · Stage 1 (Dark)"}
                      </p>
                    </div>
                  </div>

                  <div>
                    {isSwitching ? (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                    ) : isCurrent ? (
                      <Badge variant="default" className="text-2xs font-bold gap-1">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        ACTIVE
                      </Badge>
                    ) : (
                      <span className="text-2xs text-muted-foreground font-semibold px-2 py-1 rounded bg-muted">
                        Select
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border bg-muted/20">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={Boolean(switchingTo)}
            className="w-full h-11 text-xs font-semibold rounded-lg cursor-pointer"
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
