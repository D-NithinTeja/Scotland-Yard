/**
 * Time utilities — Scotland Yard Operations Application
 *
 * All official event timestamps are stored as UTC in the database (server-generated).
 * This module converts them to Indian Standard Time (IST = UTC+5:30) for display
 * to event staff.
 *
 * RULE-010: Official timestamps are server-generated; client clocks are not trusted.
 * FR-059:   Timestamps stored as UTC; displayed as IST.
 */

const IST_LOCALE = 'en-IN'
const IST_TIMEZONE = 'Asia/Kolkata'

/**
 * Converts a UTC timestamp to a full IST date-time string.
 *
 * @example
 *   toIST('2026-09-23T09:07:18.000Z') → '23/09/2026, 14:37:18'
 */
export function toIST(utcTimestamp: string | Date): string {
  const date =
    typeof utcTimestamp === 'string' ? new Date(utcTimestamp) : utcTimestamp

  return date.toLocaleString(IST_LOCALE, {
    timeZone: IST_TIMEZONE,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

/**
 * Converts a UTC timestamp to an IST time-only string (HH:MM:SS).
 *
 * Used for displaying the official completion time on the sticker prompt screen.
 * Example display: "Official time: 14:37:18"
 *
 * @example
 *   toISTTime('2026-09-23T09:07:18.000Z') → '14:37:18'
 */
export function toISTTime(utcTimestamp: string | Date): string {
  const date =
    typeof utcTimestamp === 'string' ? new Date(utcTimestamp) : utcTimestamp

  return date.toLocaleTimeString(IST_LOCALE, {
    timeZone: IST_TIMEZONE,
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
