import { describe, expect, it } from "vitest"

import { calculateDeficit, calculatePaceForecast, calculatePaceStatus } from "@/lib/pace-status"

const ONE_DAY_MS = 24 * 60 * 60 * 1000

function midPeriodNowAndReset() {
  const resetsAtMs = Date.parse("2026-02-03T00:00:00.000Z")
  const nowMs = Date.parse("2026-02-02T12:00:00.000Z")
  return { resetsAtMs, nowMs }
}

describe("pace-status", () => {
  it("returns null for non-finite inputs", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    expect(calculatePaceStatus(Number.NaN, 100, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
    expect(calculatePaceStatus(10, Number.POSITIVE_INFINITY, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
    expect(calculatePaceStatus(10, 100, Number.NaN, ONE_DAY_MS, nowMs)).toBeNull()
    expect(calculatePaceStatus(10, 100, resetsAtMs, Number.NaN, nowMs)).toBeNull()
    expect(calculatePaceStatus(10, 100, resetsAtMs, ONE_DAY_MS, Number.NaN)).toBeNull()
  })

  it("returns null for invalid limits or period duration", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    expect(calculatePaceStatus(10, 0, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
    expect(calculatePaceStatus(10, -5, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
    expect(calculatePaceStatus(10, 100, resetsAtMs, 0, nowMs)).toBeNull()
    expect(calculatePaceStatus(10, 100, resetsAtMs, -ONE_DAY_MS, nowMs)).toBeNull()
  })

  it("returns null when period has not started or is already reset", () => {
    const resetsAtMs = Date.parse("2026-02-03T00:00:00.000Z")
    const periodDurationMs = ONE_DAY_MS
    const periodStartMs = resetsAtMs - periodDurationMs
    expect(calculatePaceStatus(10, 100, resetsAtMs, periodDurationMs, periodStartMs)).toBeNull()
    expect(calculatePaceStatus(10, 100, resetsAtMs, periodDurationMs, resetsAtMs)).toBeNull()
    expect(calculatePaceStatus(10, 100, resetsAtMs, periodDurationMs, resetsAtMs + 1)).toBeNull()
  })

  it("returns null when less than minimum elapsed time in the period", () => {
    const resetsAtMs = Date.parse("2026-02-03T00:00:00.000Z")
    const periodDurationMs = ONE_DAY_MS
    const periodStartMs = resetsAtMs - periodDurationMs
    const minElapsed = Math.max(60_000, periodDurationMs * 0.01)
    const beforeThresholdNowMs = periodStartMs + Math.floor(minElapsed * 0.5)
    expect(calculatePaceStatus(10, 100, resetsAtMs, periodDurationMs, beforeThresholdNowMs)).toBeNull()
  })

  it("returns null for zero usage (no burn rate to project)", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    expect(calculatePaceStatus(0, 100, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
  })

  it("returns behind for over-limit usage (skips 5% threshold)", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    const result = calculatePaceStatus(120, 100, resetsAtMs, ONE_DAY_MS, nowMs)
    expect(result).toEqual({ status: "behind", projectedUsage: 240 })
  })

  it("classifies ahead of pace", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    const result = calculatePaceStatus(30, 100, resetsAtMs, ONE_DAY_MS, nowMs)
    expect(result).toEqual({ status: "ahead", projectedUsage: 60 })
  })

  it("classifies on-track", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    const result = calculatePaceStatus(45, 100, resetsAtMs, ONE_DAY_MS, nowMs)
    expect(result).toEqual({ status: "on-track", projectedUsage: 90 })
  })

  it("classifies behind", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    const result = calculatePaceStatus(60, 100, resetsAtMs, ONE_DAY_MS, nowMs)
    expect(result).toEqual({ status: "behind", projectedUsage: 120 })
  })

  it("keeps 80% projected usage in ahead status", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    const result = calculatePaceStatus(40, 100, resetsAtMs, ONE_DAY_MS, nowMs)
    expect(result).toEqual({ status: "ahead", projectedUsage: 80 })
  })

  it("keeps 100% projected usage in on-track status", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    const result = calculatePaceStatus(50, 100, resetsAtMs, ONE_DAY_MS, nowMs)
    expect(result).toEqual({ status: "on-track", projectedUsage: 100 })
  })
})

describe("calculateDeficit", () => {
  it("returns null for non-finite inputs", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    expect(calculateDeficit(Number.NaN, 100, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
    expect(calculateDeficit(10, Number.POSITIVE_INFINITY, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
    expect(calculateDeficit(10, 100, Number.NaN, ONE_DAY_MS, nowMs)).toBeNull()
  })

  it("returns null for invalid limits or period duration", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    expect(calculateDeficit(10, 0, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
    expect(calculateDeficit(10, 100, resetsAtMs, 0, nowMs)).toBeNull()
  })

  it("returns null when period has not started or is already reset", () => {
    const resetsAtMs = Date.parse("2026-02-03T00:00:00.000Z")
    const periodStartMs = resetsAtMs - ONE_DAY_MS
    expect(calculateDeficit(60, 100, resetsAtMs, ONE_DAY_MS, periodStartMs)).toBeNull()
    expect(calculateDeficit(60, 100, resetsAtMs, ONE_DAY_MS, resetsAtMs)).toBeNull()
  })

  it("returns null when less than minimum elapsed time in the period", () => {
    const resetsAtMs = Date.parse("2026-02-03T00:00:00.000Z")
    const periodStartMs = resetsAtMs - ONE_DAY_MS
    const minElapsed = Math.max(60_000, ONE_DAY_MS * 0.01)
    const earlyMs = periodStartMs + Math.floor(minElapsed * 0.5)
    expect(calculateDeficit(60, 100, resetsAtMs, ONE_DAY_MS, earlyMs)).toBeNull()
  })

  it("returns deficit for over-limit usage even before minimum elapsed time", () => {
    const resetsAtMs = Date.parse("2026-02-03T00:00:00.000Z")
    const periodStartMs = resetsAtMs - ONE_DAY_MS
    const minElapsed = Math.max(60_000, ONE_DAY_MS * 0.01)
    const earlyMs = periodStartMs + Math.floor(minElapsed * 0.5)
    const deficit = calculateDeficit(120, 100, resetsAtMs, ONE_DAY_MS, earlyMs)
    expect(deficit).toBeCloseTo(119.5, 6)
  })

  it("returns deficit when usage exceeds expected pace", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    // 50% elapsed, 60% used → deficit = 60 - 50 = 10
    expect(calculateDeficit(60, 100, resetsAtMs, ONE_DAY_MS, nowMs)).toBe(10)
  })

  it("returns null when usage is at or below expected pace", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    // 50% elapsed, 50% used → no deficit
    expect(calculateDeficit(50, 100, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
    // 50% elapsed, 30% used → ahead
    expect(calculateDeficit(30, 100, resetsAtMs, ONE_DAY_MS, nowMs)).toBeNull()
  })

  it("returns deficit when over limit", () => {
    const { resetsAtMs, nowMs } = midPeriodNowAndReset()
    // 50% elapsed, 120% used → deficit = 120 - 50 = 70
    expect(calculateDeficit(120, 100, resetsAtMs, ONE_DAY_MS, nowMs)).toBe(70)
  })
})

describe("calculatePaceForecast", () => {
  const WEEK_MS = 7 * ONE_DAY_MS
  const FIVE_HOURS_MS = 5 * 60 * 60 * 1000

  it("computes exact exhaustion ETA and daily target pace for 66% used with 5d left", () => {
    const resetsAtMs = Date.parse("2026-12-05T02:00:00.000Z")
    const nowMs = resetsAtMs - 5 * ONE_DAY_MS
    const forecast = calculatePaceForecast(66, 100, resetsAtMs, WEEK_MS, nowMs)
    expect(forecast).not.toBeNull()
    expect(forecast?.status).toBe("behind")
    expect(forecast?.isBurningFast).toBe(true)
    expect(forecast?.isUseItOrLoseIt).toBe(false)
    expect(forecast?.rateUnit).toBe("day")
    expect(forecast?.currentRatePctPerUnit).toBeCloseTo(33, 5)
    expect(forecast?.safeTargetRatePctPerUnit).toBeCloseTo(6.8, 5)
    // 34% left at 33%/day = 1.0303 days (~24h 44m)
    const expectedEtaMs = (34 / 33) * ONE_DAY_MS
    expect(forecast?.projectedExhaustAtMs).toBeCloseTo(nowMs + expectedEtaMs, -2)
    expect(forecast?.earlyByMs).toBeCloseTo(5 * ONE_DAY_MS - expectedEtaMs, -2)
  })

  it("computes daily pace for 34% used with 5d left", () => {
    const resetsAtMs = Date.parse("2026-12-05T02:00:00.000Z")
    const nowMs = resetsAtMs - 5 * ONE_DAY_MS
    const forecast = calculatePaceForecast(34, 100, resetsAtMs, WEEK_MS, nowMs)
    expect(forecast?.isBurningFast).toBe(true)
    expect(forecast?.currentRatePctPerUnit).toBeCloseTo(17, 5)
    expect(forecast?.safeTargetRatePctPerUnit).toBeCloseTo(13.2, 5)
  })

  it("suppresses burning-fast flag during fresh multi-day warm-up or low usage", () => {
    const resetsAtMs = Date.parse("2026-12-07T00:00:00.000Z")
    const periodStartMs = resetsAtMs - WEEK_MS
    // 7 hours into a 7-day weekly window with 14% used (e.g. OpenCode Go Monday start)
    const earlyNowMs = periodStartMs + 7 * 60 * 60 * 1000
    const earlyForecast = calculatePaceForecast(14, 100, resetsAtMs, WEEK_MS, earlyNowMs)
    expect(earlyForecast?.status).toBe("behind")
    expect(earlyForecast?.isBurningFast).toBe(false)

    // After 2 days with only 18% used (under 20% usage floor), still suppress
    const lowUseNowMs = periodStartMs + 2 * ONE_DAY_MS
    const lowUseForecast = calculatePaceForecast(18, 100, resetsAtMs, WEEK_MS, lowUseNowMs)
    expect(lowUseForecast?.isBurningFast).toBe(false)
  })

  it("uses hourly rate unit for 5-hour session windows", () => {
    const resetsAtMs = Date.parse("2026-12-01T05:00:00.000Z")
    const nowMs = resetsAtMs - 3 * 60 * 60 * 1000 // 2h elapsed, 3h left
    const forecast = calculatePaceForecast(60, 100, resetsAtMs, FIVE_HOURS_MS, nowMs)
    expect(forecast?.rateUnit).toBe("hour")
    expect(forecast?.isBurningFast).toBe(true)
    expect(forecast?.currentRatePctPerUnit).toBeCloseTo(30, 5)
    expect(forecast?.safeTargetRatePctPerUnit).toBeCloseTo(40 / 3, 5)
  })

  it("flags Use It or Lose It near end of >=24h window with low projected usage", () => {
    const resetsAtMs = Date.parse("2026-12-05T02:00:00.000Z")
    const nowMs = resetsAtMs - ONE_DAY_MS // 6d / 7d elapsed (~85.7%)
    const forecast = calculatePaceForecast(20, 100, resetsAtMs, WEEK_MS, nowMs)
    expect(forecast?.isBurningFast).toBe(false)
    expect(forecast?.isUseItOrLoseIt).toBe(true)
    const zeroForecast = calculatePaceForecast(0, 100, resetsAtMs, WEEK_MS, nowMs)
    expect(zeroForecast?.isUseItOrLoseIt).toBe(true)
  })
})
