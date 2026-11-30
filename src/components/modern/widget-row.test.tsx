import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { WidgetRow } from "@/components/modern/widget-row"
import type { WidgetData } from "@/lib/widget-data"

function meter(over: Partial<WidgetData> = {}): WidgetData {
  return {
    metricId: "p:session",
    label: "Session",
    displayName: "Test",
    kind: "progress",
    bounded: true,
    used: 90,
    limit: 100,
    resetsAt: null,
    periodDurationMs: null,
    textValue: "90% used",
    textSecondary: null,
    paceStatus: "behind",
    paceDetail: null,
    isLimitReached: false,
    ...over,
  }
}

describe("WidgetRow", () => {
  it("keeps Modern meters static (no bar sheen, sparks, pulsing dots, or pace dots)", () => {
    const { container } = render(<WidgetRow data={meter()} />)
    expect(container.querySelector(".motion-bar-fill")).toBeNull()
    expect(container.querySelector(".motion-sparks")).toBeNull()
    expect(container.querySelector(".motion-bar-hot")).toBeNull()
    expect(container.querySelector(".motion-dot")).toBeNull()
    expect(container.querySelector(".w-2.h-2.rounded-full")).toBeNull()
    expect(container.querySelector('[aria-label="Will run out"]')).toBeNull()
    expect(container.querySelector('[aria-label="Limit reached"]')).toBeNull()
  })

  it("does not render pace dots even when limit is reached", () => {
    const { container } = render(
      <WidgetRow data={meter({ used: 100, textValue: "100%", isLimitReached: true })} />,
    )
    expect(container.querySelector(".w-2.h-2.rounded-full")).toBeNull()
    expect(container.querySelector('[aria-label="Limit reached"]')).toBeNull()
  })

  it("renders even-pace marker and inline Burning fast summary", () => {
    const { container } = render(
      <WidgetRow
        data={meter({
          paceMarkerPercent: 28.5,
          isBurningFast: true,
          burningFastSummary: "Runs out Mon 7:20 PM (3d 23h early)",
          paceComparisonText: "Burning 33% per day (safe pace: 6.8% per day)",
          textSecondary: "Resets in 5d",
        })}
      />,
    )
    const marker = container.querySelector<HTMLElement>('[data-slot="progress-marker"]')
    expect(marker).toBeTruthy()
    expect(marker?.style.left).toBe("28.5%")
    expect(screen.getByText("Burning fast")).toBeInTheDocument()
    expect(screen.getByText("Runs out Mon 7:20 PM (3d 23h early)")).toBeInTheDocument()
    expect(screen.getByText("Resets in 5d")).toBeInTheDocument()
  })

  it("renders Use it or lose it badge when underutilized near reset", () => {
    render(<WidgetRow data={meter({ used: 15, textValue: "15%", paceStatus: "ahead", isUseItOrLoseIt: true })} />)
    expect(screen.getByText("Use it or lose it")).toBeInTheDocument()
  })

  it("inverts compact rows cleanly with inline reset label and omits sub-row when not burning fast", () => {
    const { container } = render(
      <WidgetRow
        compact
        data={meter({
          used: 34,
          textValue: "34%",
          textSecondary: "Resets in 6d",
          isBurningFast: false,
          burningFastSummary: null,
        })}
      />,
    )
    const root = container.firstElementChild as HTMLElement
    expect(root.children.length).toBe(2)
    expect(screen.getByText("Resets in 6d")).toBeInTheDocument()
    expect(screen.getByText("34%")).toBeInTheDocument()
  })

  it("still shows inline Burning fast summary below bar in compact mode", () => {
    const { container } = render(
      <WidgetRow
        compact
        data={meter({
          used: 80,
          textValue: "80%",
          textSecondary: "Resets in 5d",
          isBurningFast: true,
          burningFastSummary: "Runs out Mon 7:20 PM (3d 23h early)",
        })}
      />,
    )
    const root = container.firstElementChild as HTMLElement
    expect(root.children.length).toBe(3)
    expect(screen.getByText("Resets in 5d")).toBeInTheDocument()
    expect(screen.getByText("Runs out Mon 7:20 PM (3d 23h early)")).toBeInTheDocument()
  })
})
