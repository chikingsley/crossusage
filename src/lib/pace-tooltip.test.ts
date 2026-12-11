import { describe, expect, it } from "vitest"

import { calculatePaceForecast, calculatePaceStatus, type PaceResult } from "@/lib/pace-status"
import {
  buildPaceDetailText,
  buildPaceTooltipData,
  formatBurningFastInlineSummary,
  formatCompactDuration,
  formatDeficitText,
  formatPaceComparisonText,
  formatProjectedExhaustLabel,
  formatRatePerUnit,
  formatRunsOutText,
  getPaceStatusText,
} from "@/lib/pace-tooltip"

const ONE_DAY_MS = 24 * 60 * 60 * 1000
const resetsAtMs = Date.parse("2026-02-03T00:00:00.000Z")
const nowMs = Date.parse("2026-02-02T12:00:00.000Z")

describe("pace-tooltip", () => {
  it("maps pace status labels", () => {
    expect(getPaceStatusText("ahead")).toBe("Plenty of room")
    expect(getPaceStatusText("on-track")).toBe("Right on target")
    expect(getPaceStatusText("behind")).toBe("Will run out")
  })

  it("formats compact durations", () => {
    expect(formatCompactDuration(30_000)).toBe("<1m")
    expect(formatCompactDuration(5 * 60_000)).toBe("5m")
    expect(formatCompactDuration((8 * 60 + 5) * 60_000)).toBe("8h 5m")
    expect(formatCompactDuration((2 * 24 + 3) * 60 * 60_000)).toBe("2d 3h")
  })

  it("returns null for invalid compact duration", () => {
    expect(formatCompactDuration(Number.NaN)).toBeNull()
    expect(formatCompactDuration(0)).toBeNull()
  })

  it("shows 'Limit in' ETA for behind pace", () => {
    // projectedUsage=120, rate=120/ONE_DAY_MS, ETA=(100-60)/rate = 8h
    const paceResult: PaceResult = { status: "behind", projectedUsage: 120 }
    const detail = buildPaceDetailText({
      paceResult,
      used: 60,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "used",
    })
    expect(detail).toBe("Limit in 8h 0m")
  })

  it("shows projected % used at reset for on-track (displayMode=used)", () => {
    const paceResult: PaceResult = { status: "on-track", projectedUsage: 90 }
    const detail = buildPaceDetailText({
      paceResult,
      used: 45,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "used",
    })
    expect(detail).toBe("90% used at reset")
  })

  it("shows projected % left at reset for on-track (displayMode=left)", () => {
    const paceResult: PaceResult = { status: "on-track", projectedUsage: 90 }
    const detail = buildPaceDetailText({
      paceResult,
      used: 45,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "left",
    })
    expect(detail).toBe("10% left at reset")
  })

  it("shows projected % for ahead (displayMode=used)", () => {
    const paceResult: PaceResult = { status: "ahead", projectedUsage: 60 }
    const detail = buildPaceDetailText({
      paceResult,
      used: 30,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "used",
    })
    expect(detail).toBe("60% used at reset")
  })

  it("shows projected % for ahead (displayMode=left)", () => {
    const paceResult: PaceResult = { status: "ahead", projectedUsage: 60 }
    const detail = buildPaceDetailText({
      paceResult,
      used: 30,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "left",
    })
    expect(detail).toBe("40% left at reset")
  })

  it("clamps projected percent to 100% when behind without ETA", () => {
    // projectedUsage=120 > limit, but used=0 so rate=0 → no ETA → falls through to clamped %
    const paceResult: PaceResult = { status: "behind", projectedUsage: 120 }
    const detail = buildPaceDetailText({
      paceResult,
      used: 0,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "used",
    })
    expect(detail).toBe("100% used at reset")
  })

  it("clamps projected percent in left mode when behind without ETA", () => {
    const paceResult: PaceResult = { status: "behind", projectedUsage: 120 }
    const detail = buildPaceDetailText({
      paceResult,
      used: 0,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "left",
    })
    expect(detail).toBe("0% left at reset")
  })

  it("returns null when pace result is unavailable", () => {
    const detail = buildPaceDetailText({
      paceResult: null,
      used: 30,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "used",
    })
    expect(detail).toBeNull()
  })

  it("falls through to projected % when ETA exceeds remaining time", () => {
    // 90% used at 23:59, only 1 min left — ETA would be ~1.1min but limit won't be hit before reset
    const lateNowMs = Date.parse("2026-02-02T23:59:00.000Z")
    const paceResult: PaceResult = { status: "behind", projectedUsage: 110 }
    const detail = buildPaceDetailText({
      paceResult,
      used: 90,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs: lateNowMs,
      displayMode: "used",
    })
    expect(detail).toBe("100% used at reset")
  })
})

describe("formatRunsOutText", () => {
  it("returns ETA text when behind pace", () => {
    const paceResult: PaceResult = { status: "behind", projectedUsage: 120 }
    const result = formatRunsOutText({
      paceResult,
      used: 60,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
    })
    expect(result).toBe("Runs out in 8h 0m")
  })

  it("keeps runs-out and limit-in duration text aligned", () => {
    const paceResult: PaceResult = { status: "behind", projectedUsage: 120 }
    const runsOut = formatRunsOutText({
      paceResult,
      used: 60,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
    })
    const detail = buildPaceDetailText({
      paceResult,
      used: 60,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
      displayMode: "used",
    })
    expect(runsOut).toBe("Runs out in 8h 0m")
    expect(detail).toBe("Limit in 8h 0m")
  })

  it("returns null when ahead of pace", () => {
    const paceResult: PaceResult = { status: "ahead", projectedUsage: 60 }
    expect(formatRunsOutText({
      paceResult,
      used: 30,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
    })).toBeNull()
  })

  it("returns null when on-track", () => {
    const paceResult: PaceResult = { status: "on-track", projectedUsage: 90 }
    expect(formatRunsOutText({
      paceResult,
      used: 45,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
    })).toBeNull()
  })

  it("returns null when ETA exceeds remaining time", () => {
    const lateNowMs = Date.parse("2026-02-02T23:59:00.000Z")
    const paceResult: PaceResult = { status: "behind", projectedUsage: 110 }
    expect(formatRunsOutText({
      paceResult,
      used: 90,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs: lateNowMs,
    })).toBeNull()
  })

  it("returns null when pace result is null", () => {
    expect(formatRunsOutText({
      paceResult: null,
      used: 60,
      limit: 100,
      periodDurationMs: ONE_DAY_MS,
      resetsAtMs,
      nowMs,
    })).toBeNull()
  })
})

describe("formatDeficitText", () => {
  it("formats percent deficit in used mode", () => {
    expect(formatDeficitText(4, { kind: "percent" }, "used")).toBe("4% in deficit")
  })

  it("formats percent deficit in left mode", () => {
    expect(formatDeficitText(4, { kind: "percent" }, "left")).toBe("4% short")
  })

  it("formats dollar deficit", () => {
    expect(formatDeficitText(12.5, { kind: "dollars" }, "used")).toBe("$12.50 in deficit")
  })

  it("formats count deficit", () => {
    expect(formatDeficitText(15, { kind: "count", suffix: "requests" }, "used")).toBe("15 requests in deficit")
  })

  it("formats decimal count deficit without forced trailing zeros", () => {
    expect(formatDeficitText(4.5, { kind: "count", suffix: "requests" }, "used")).toBe("4.5 requests in deficit")
  })

  it("rounds percent deficit", () => {
    expect(formatDeficitText(4.7, { kind: "percent" }, "used")).toBe("5% in deficit")
  })

  it("returns null for tiny percent deficits that round to zero", () => {
    expect(formatDeficitText(0.3, { kind: "percent" }, "used")).toBeNull()
    expect(formatDeficitText(0.3, { kind: "percent" }, "left")).toBeNull()
  })

  it("returns null for tiny dollar deficits that round to zero", () => {
    expect(formatDeficitText(0.004, { kind: "dollars" }, "used")).toBeNull()
  })

  it("returns null for tiny count deficits that round to zero", () => {
    expect(formatDeficitText(0.004, { kind: "count", suffix: "requests" }, "used")).toBeNull()
  })

  it("shows the first displayable percent deficit", () => {
    expect(formatDeficitText(0.5, { kind: "percent" }, "used")).toBe("1% in deficit")
  })

  it("shows the first displayable dollar deficit", () => {
    expect(formatDeficitText(0.005, { kind: "dollars" }, "used")).toBe("$0.01 in deficit")
  })

  it("shows the first displayable count deficit", () => {
    expect(formatDeficitText(0.005, { kind: "count", suffix: "requests" }, "used")).toBe("0.01 requests in deficit")
  })

  it("formats exact projected run-out label and inline summary", () => {
    const weekMs = 7 * ONE_DAY_MS
    const resets = Date.parse("2026-12-05T02:00:00.000Z")
    const now = resets - 5 * ONE_DAY_MS
    const forecast = calculatePaceForecast(66, 100, resets, weekMs, now)
    expect(forecast).not.toBeNull()
    const label = formatProjectedExhaustLabel(forecast!.projectedExhaustAtMs!, now, "24h")
    expect(label).toBeTruthy()
    expect(label).toMatch(/Tomorrow|Today|\w+/)
    expect(formatRatePerUnit(33, "day")).toBe("33%/d")
    expect(formatRatePerUnit(6.84, "day")).toBe("6.8%/d")
    expect(formatRatePerUnit(25, "hour")).toBe("25%/h")
    const summary = formatBurningFastInlineSummary({
      forecast,
      nowMs: now,
      timeFormatMode: "24h",
    })
    expect(summary).toContain("Runs out ")
    expect(summary).toContain("early)")
    expect(formatPaceComparisonText(forecast!)).toBe(
      "Burning 33% per day (safe pace: 6.8% per day)",
    )
  })

  it("builds fuel-gauge pace tooltip for ahead-of-pace weekly window (left mode)", () => {
    const weekMs = 7 * ONE_DAY_MS
    const resets = Date.parse("2026-12-12T22:55:10.000Z")
    const now = resets - (45 * 60 * 60 * 1000) // 1d 21h left (~73.2% elapsed)
    const paceResult = calculatePaceStatus(44, 100, resets, weekMs, now)
    const forecast = calculatePaceForecast(44, 100, resets, weekMs, now)
    const tooltip = buildPaceTooltipData({
      used: 44,
      limit: 100,
      displayMode: "left",
      resetsAtMs: resets,
      periodDurationMs: weekMs,
      nowMs: now,
      timeFormatMode: "24h",
      paceResult,
      forecast,
    })
    expect(tooltip).not.toBeNull()
    expect(tooltip?.headline).toBe("Plenty of room")
    expect(tooltip?.tone).toBe("ahead")
    expect(tooltip?.markerLine).toBe("White tick: 27% left (73% of 7d elapsed)")
    expect(tooltip?.deltaLine).toBe("+29% ahead of even pace")
    expect(tooltip?.projectionLine).toBe("Projected: 40% left at reset")
    expect(tooltip?.rateLine).toBe("Pace: 8.6%/d · Safe: 30%/d")
  })

  it("builds pace tooltip for behind-pace monthly window with run-out ETA", () => {
    const monthMs = 30 * ONE_DAY_MS
    const resets = Date.parse("2026-12-30T02:07:28.000Z")
    const now = resets - 19 * ONE_DAY_MS // 11d elapsed (~36.7%)
    const paceResult = calculatePaceStatus(51, 100, resets, monthMs, now)
    const forecast = calculatePaceForecast(51, 100, resets, monthMs, now)
    const tooltip = buildPaceTooltipData({
      used: 51,
      limit: 100,
      displayMode: "left",
      resetsAtMs: resets,
      periodDurationMs: monthMs,
      nowMs: now,
      timeFormatMode: "24h",
      paceResult,
      forecast,
    })
    expect(tooltip).not.toBeNull()
    expect(tooltip?.headline).toBe("Will run out")
    expect(tooltip?.tone).toBe("behind")
    expect(tooltip?.markerLine).toBe("White tick: 63% left (37% of 30d elapsed)")
    expect(tooltip?.deltaLine).toBe("14% behind even pace")
    expect(tooltip?.projectionLine).toMatch(/^Runs out .+\(.+ early\)$/)
    expect(tooltip?.rateLine).toBe("Pace: 4.6%/d · Safe: 2.6%/d")
  })

  it("builds pace tooltip in used mode and handles untouched or limit-reached windows", () => {
    const weekMs = 7 * ONE_DAY_MS
    const resets = Date.parse("2026-12-12T22:55:10.000Z")
    const now = resets - 3.5 * ONE_DAY_MS // 50% elapsed
    const paceResult = calculatePaceStatus(20, 100, resets, weekMs, now)
    const forecast = calculatePaceForecast(20, 100, resets, weekMs, now)
    const usedTooltip = buildPaceTooltipData({
      used: 20,
      limit: 100,
      displayMode: "used",
      resetsAtMs: resets,
      periodDurationMs: weekMs,
      nowMs: now,
      paceResult,
      forecast,
    })
    expect(usedTooltip?.markerLine).toBe("White tick: 50% used (50% of 7d elapsed)")
    expect(usedTooltip?.projectionLine).toBe("Projected: 40% used at reset")

    const emptyTooltip = buildPaceTooltipData({
      used: 0,
      limit: 100,
      displayMode: "left",
      resetsAtMs: resets,
      periodDurationMs: weekMs,
      nowMs: now,
      paceResult: null,
      forecast: null,
    })
    expect(emptyTooltip?.headline).toBe("Full quota")
    expect(emptyTooltip?.tone).toBe("ahead")
    expect(emptyTooltip?.rateLine).toBe("Pace: 0%/d · Safe: 29%/d")

    const maxedTooltip = buildPaceTooltipData({
      used: 100,
      limit: 100,
      displayMode: "left",
      resetsAtMs: resets,
      periodDurationMs: weekMs,
      nowMs: now,
      paceResult: { status: "behind", projectedUsage: 200 },
      forecast: null,
    })
    expect(maxedTooltip?.headline).toBe("Limit reached")
    expect(maxedTooltip?.tone).toBe("behind")
    expect(maxedTooltip?.deltaLine).toBeNull()
  })

  it("omits safe pace when remaining time is too short and rate exceeds 100% per unit", () => {
    const fiveHoursMs = 5 * 60 * 60 * 1000
    const resets = Date.parse("2026-12-11T05:00:00.000Z")
    const now = resets - 10 * 60 * 1000 // 10m left, 50% remaining => 300%/h safe rate
    const paceResult = calculatePaceStatus(50, 100, resets, fiveHoursMs, now)
    const forecast = calculatePaceForecast(50, 100, resets, fiveHoursMs, now)
    const tooltip = buildPaceTooltipData({
      used: 50,
      limit: 100,
      displayMode: "left",
      resetsAtMs: resets,
      periodDurationMs: fiveHoursMs,
      nowMs: now,
      paceResult,
      forecast,
    })
    expect(tooltip?.rateLine).toBe("Pace: 10%/h")
  })
})
