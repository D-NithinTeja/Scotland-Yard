"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, ArrowLeftRight, Check, X, Loader2, AlertCircle } from "lucide-react";
import { ALL_LOCATIONS, type LocationCode } from "@/lib/teams/getTeamStatus";
import { LOCATION_NAMES } from "@/components/pavilion/LocationStatusGrid";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

export interface StationSwitcherProps {
  currentStation: LocationCode | null;
  currentStationName?: string | null;
  compact?: boolean;
  onStationSwitched?: (newStation: LocationCode) => void;
}

export function StationSwitcher({
  currentStation,
  currentStationName,
  compact = false,
  onStationSwitched,
}: StationSwitcherProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [activeStation, setActiveStation] = useState<LocationCode | null>(currentStation);
  const [switchingTo, setSwitchingTo] = useState<LocationCode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeName = activeStation
    ? LOCATION_NAMES[activeStation] || currentStationName || activeStation
    : "No Station";

  async function handleSwitch(targetStation: LocationCode) {
    if (targetStation === activeStation) {
      setIsOpen(false);
      return;
    }

    setSwitchingTo(targetStation);
    setError(null);

    try {
      const response = await fetch("/api/location/switch-station", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ station: targetStation }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to switch station");
      }

      setActiveStation(targetStation);
      setIsOpen(false);
      if (onStationSwitched) {
        onStationSwitched(targetStation);
      }
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Failed to switch station. Please retry.");
    } finally {
      setSwitchingTo(null);
    }
  }

  return (
    <>
      {/* 1. Main Display / Trigger */}
      {compact ? (
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary/10 border border-primary/20 text-xs font-semibold">
            <MapPin className="h-3 w-3 text-primary" aria-hidden="true" />
            <span className="font-mono text-primary font-bold">Station {activeStation || "None"}</span>
            {activeStation && (
              <span className="text-muted-foreground hidden sm:inline">— {activeName}</span>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="switch-station-button"
            onClick={() => setIsOpen(true)}
            className="text-xs h-7 px-2.5 font-semibold"
          >
            <ArrowLeftRight className="h-3 w-3 mr-1" aria-hidden="true" />
            Switch Station
          </Button>
        </div>
      ) : (
        <div
          data-testid="assigned-station-card"
          className="rounded-xl border border-primary/30 bg-card p-6 shadow-xs"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 mb-2.5">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Your Assigned Station
              </span>
              <h1
                data-testid="station-display-name"
                className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground flex items-center flex-wrap gap-2"
              >
                <span className="font-mono text-primary mr-1">{activeStation || "None"}</span>
                <span className="text-muted-foreground">—</span>
                <span>{activeName}</span>
              </h1>
              <p className="text-xs text-muted-foreground mt-2">
                All team check-ins, game attempts, and completions will be recorded under this station.
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              data-testid="switch-station-button"
              onClick={() => setIsOpen(true)}
              className="self-start sm:self-center font-bold text-xs h-10 px-4 shrink-0"
            >
              <ArrowLeftRight className="h-4 w-4 mr-1.5" aria-hidden="true" />
              Switch Station
            </Button>
          </div>
        </div>
      )}

      {/* 2. Switch Station Modal Dialog */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="switch-station-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-xs"
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-lg space-y-5 animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-border pb-3">
              <div>
                <h2 id="switch-station-title" className="text-lg font-bold text-foreground">
                  Switch Active Station
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Select the station you are currently operating.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  if (!switchingTo) setIsOpen(false);
                }}
                disabled={Boolean(switchingTo)}
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {error && (
              <Alert variant="destructive" data-testid="switch-station-error">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription className="text-xs font-medium">{error}</AlertDescription>
              </Alert>
            )}

            {/* Stations Selection Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ALL_LOCATIONS.map((code) => {
                const name = LOCATION_NAMES[code] || code;
                const isActive = activeStation === code;
                const isCurrentSwitching = switchingTo === code;

                return (
                  <button
                    key={code}
                    type="button"
                    disabled={Boolean(switchingTo)}
                    onClick={() => handleSwitch(code)}
                    data-testid={`select-station-${code}`}
                    className={cn(
                      "flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors font-sans focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer disabled:cursor-not-allowed",
                      isActive
                        ? "border-primary bg-primary/10 text-primary font-bold ring-1 ring-primary/30"
                        : "border-border bg-card hover:bg-muted/60 text-foreground",
                      Boolean(switchingTo) && !isCurrentSwitching && "opacity-50"
                    )}
                  >
                    <div className="space-y-0.5 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-bold tracking-tight">
                          {code}
                        </span>
                        {isActive && (
                          <Badge variant="default" className="text-3xs px-1.5 py-0 font-bold">
                            CURRENT
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {name}
                      </p>
                    </div>

                    <div>
                      {isCurrentSwitching ? (
                        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                      ) : isActive ? (
                        <Check className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                      ) : (
                        <span className="text-xs text-muted-foreground font-semibold">Select</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end pt-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsOpen(false)}
                disabled={Boolean(switchingTo)}
                className="text-xs"
              >
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
