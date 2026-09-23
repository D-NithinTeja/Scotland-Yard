"use client";

import { Award } from "lucide-react";

export interface StickerPromptProps {
  stationCode: string;
  stationName?: string;
}

/**
 * StickerPrompt component — Prompt to issue physical sticker after server confirmation.
 *
 * Requirements satisfied:
 *   - FR-022: Display completion confirmation and sticker prompt
 *   - FR-061: Sticker prompt appears ONLY after server confirms the database write
 *   - RULE-016: Explicit volunteer sticker instruction
 */
export function StickerPrompt({ stationCode, stationName }: StickerPromptProps) {
  return (
    <div
      data-testid="sticker-prompt"
      className="p-5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-center space-y-2 text-amber-950 dark:text-amber-200"
    >
      <div 
        aria-hidden="true" 
        className="w-10 h-10 bg-amber-500/20 text-amber-700 dark:text-amber-400 rounded-full flex items-center justify-center mx-auto"
      >
        <Award className="h-5 w-5" aria-hidden="true" />
      </div>
      <div>
        <p className="text-lg font-bold tracking-tight">
          Issue <span className="font-mono text-xl">{stationCode}</span> sticker
        </p>
        {stationName && (
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 mt-0.5">
            Station: {stationName}
          </p>
        )}
      </div>
      <p className="text-2xs font-medium text-amber-800/80 dark:text-amber-300/80">
        Affix physical sticker to the team&apos;s physical route card now.
      </p>
    </div>
  );
}
