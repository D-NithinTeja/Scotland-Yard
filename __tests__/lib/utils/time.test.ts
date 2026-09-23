/**
 * TASK-001 — Unit tests for lib/utils/time.ts
 *
 * IST is UTC+5:30. All verifications use a known UTC reference point:
 *   UTC  09:07:18 on 2026-09-23
 *   IST  14:37:18 on 2026-09-23  (09:07:18 + 05:30 = 14:37:18)
 */

import { describe, it, expect } from 'vitest'
import { toIST, toISTTime } from '@/lib/utils/time'

const UTC_SAMPLE = '2026-09-23T09:07:18.000Z'
// Expected IST: 14:37:18 (UTC 09:07:18 + 5h30m)

describe('toIST()', () => {
  it('returns a non-empty string', () => {
    const result = toIST(UTC_SAMPLE)
    expect(typeof result).toBe('string')
    expect(result.length).toBeGreaterThan(0)
  })

  it('converts UTC to IST — hour should be 14 (09 UTC + 5:30)', () => {
    const result = toIST(UTC_SAMPLE)
    expect(result).toContain('14')
  })

  it('includes the IST minute component (37)', () => {
    const result = toIST(UTC_SAMPLE)
    expect(result).toContain('37')
  })

  it('includes the IST second component (18)', () => {
    const result = toIST(UTC_SAMPLE)
    expect(result).toContain('18')
  })

  it('accepts a Date object as well as a string', () => {
    const dateObj = new Date(UTC_SAMPLE)
    const fromString = toIST(UTC_SAMPLE)
    const fromDate = toIST(dateObj)
    expect(fromDate).toBe(fromString)
  })

  it('midnight UTC (00:00:00) is 05:30 IST', () => {
    const midnight = '2026-09-23T00:00:00.000Z'
    const result = toIST(midnight)
    expect(result).toContain('05')
    expect(result).toContain('30')
  })
})

describe('toISTTime()', () => {
  it('returns a time string matching HH:MM:SS pattern', () => {
    const result = toISTTime(UTC_SAMPLE)
    expect(result).toMatch(/\d{2}:\d{2}:\d{2}/)
  })

  it('returns the correct IST hour (14)', () => {
    const result = toISTTime(UTC_SAMPLE)
    expect(result).toContain('14')
  })

  it('returns the correct IST minute (37)', () => {
    const result = toISTTime(UTC_SAMPLE)
    expect(result).toContain('37')
  })

  it('returns the correct IST second (18)', () => {
    const result = toISTTime(UTC_SAMPLE)
    expect(result).toContain('18')
  })

  it('accepts a Date object', () => {
    const dateObj = new Date(UTC_SAMPLE)
    const result = toISTTime(dateObj)
    expect(result).toContain('14')
  })
})
