import { describe, expect, it } from "vitest"
import { displayMeterFraction, meterFraction, remainingFraction, resolveWidgetData } from "@/lib/widget-data"

const ONE_HOUR_MS = 60 * 60 * 1000
const ONE_DAY_MS = 24 * ONE_HOUR_MS

describe("widget-data", () => {
  it("aligns bar fill fraction and white pace marker in left (fuel-gauge) mode", () => {
    const resetsAt = "2026-12-12T22:55:10.000Z"
    const nowMs = Date.parse(resetsAt) - 45 * ONE_HOUR_MS // 1d 21h left out of 7d (~26.8% time left)
    const data = resolveWidgetData({
      metricId: "antigravity-cli::Weekly",
      displayName: "Antigravity CLI",
      line: {
        type: "progress",
        label: "Weekly",
        used: 44,
        limit: 100,
        format: { kind: "percent" },
        resetsAt,
        periodDurationMs: 7 * ONE_DAY_MS,
        color: "#4285F4",
      },
      displayMode: "left",
      resetTimerDisplayMode: "relative",
      timeFormatMode: "24h",
      nowMs,
    })

    expect(data).not.toBeNull()
    expect(data?.displayMode).toBe("left")
    expect(data?.textValue).toBe("56% left")
    expect(meterFraction(data!)).toBeCloseTo(0.44, 5)
    expect(remainingFraction(data!)).toBeCloseTo(0.56, 5)
    expect(displayMeterFraction(data!)).toBeCloseTo(0.56, 5)
    expect(data?.paceMarkerPercent).toBeCloseTo(26.7857, 3)
    expect(data?.paceStatus).toBe("ahead")
    expect(data?.paceTooltip?.markerLine).toBe("White tick: 27% left (73% of 7d elapsed)")
    expect(data?.paceTooltip?.deltaLine).toBe("+29% ahead of even pace")
  })

  it("aligns bar fill fraction and white pace marker in used mode", () => {
    const resetsAt = "2026-12-12T22:55:10.000Z"
    const nowMs = Date.parse(resetsAt) - 45 * ONE_HOUR_MS // ~73.2% elapsed
    const data = resolveWidgetData({
      metricId: "antigravity-cli::Weekly",
      displayName: "Antigravity CLI",
      line: {
        type: "progress",
        label: "Weekly",
        used: 44,
        limit: 100,
        format: { kind: "percent" },
        resetsAt,
        periodDurationMs: 7 * ONE_DAY_MS,
        color: "#4285F4",
      },
      displayMode: "used",
      resetTimerDisplayMode: "relative",
      timeFormatMode: "24h",
      nowMs,
    })

    expect(data).not.toBeNull()
    expect(data?.displayMode).toBe("used")
    expect(data?.textValue).toBe("44%")
    expect(displayMeterFraction(data!)).toBeCloseTo(0.44, 5)
    expect(data?.paceMarkerPercent).toBeCloseTo(73.2143, 3)
    expect(data?.paceTooltip?.markerLine).toBe("White tick: 73% used (73% of 7d elapsed)")
  })
})
