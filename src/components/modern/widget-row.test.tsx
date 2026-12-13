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

  it("renders fuel-gauge remaining bar in left mode and uses green/yellow/red pace fill over brand color", () => {
    const { container } = render(
      <WidgetRow
        data={meter({
          used: 44,
          limit: 100,
          displayMode: "left",
          textValue: "56% left",
          paceStatus: "ahead",
          paceMarkerPercent: 26.8,
          periodDurationMs: 7 * 24 * 60 * 60 * 1000,
          color: "#4285F4",
        })}
      />,
    )
    const fill = container.querySelector<HTMLElement>('[data-slot="progress-fill"]')
    const marker = container.querySelector<HTMLElement>('[data-slot="progress-marker"]')
    expect(fill?.style.width).toBe("56%")
    expect(fill?.className).toContain("bg-status-ok")
    expect(fill?.style.backgroundColor).toBe("")
    expect(marker?.style.left).toBe("26.8%")
  })

  it("shows green full tank and pace marker even at 0% used in left mode", () => {
    const { container } = render(
      <WidgetRow
        data={meter({
          used: 0,
          limit: 100,
          displayMode: "left",
          textValue: "100% left",
          paceStatus: null,
          paceMarkerPercent: 60,
          periodDurationMs: 7 * 24 * 60 * 60 * 1000,
          color: "#4285F4",
        })}
      />,
    )
    const fill = container.querySelector<HTMLElement>('[data-slot="progress-fill"]')
    const marker = container.querySelector<HTMLElement>('[data-slot="progress-marker"]')
    expect(fill?.style.width).toBe("100%")
    expect(fill?.className).toContain("bg-status-ok")
    expect(marker?.style.left).toBe("60%")
  })

  it("wraps progress bar with a tooltip trigger when paceTooltip is provided", () => {
    const { container } = render(
      <WidgetRow
        data={meter({
          used: 44,
          limit: 100,
          displayMode: "left",
          textValue: "56% left",
          paceStatus: "ahead",
          paceMarkerPercent: 26.8,
          paceTooltip: {
            headline: "Plenty of room",
            tone: "ahead",
            markerLine: "White tick: 27% left (73% of 7d elapsed)",
            deltaLine: "+29% ahead of even pace",
            projectionLine: "Projected: 40% left at reset",
            rateLine: "Pace: 8.6%/d · Safe: 30%/d",
          },
        })}
      />,
    )
    expect(container.querySelector('[data-slot="tooltip-trigger"]')).toBeTruthy()
  })

  it("highlights limit-reached rows clearly in left mode even with a 0%-width fill bar and hides pace marker", () => {
    const { container } = render(
      <WidgetRow
        data={meter({
          used: 100,
          limit: 100,
          displayMode: "left",
          textValue: "0% left",
          paceMarkerPercent: 45,
          isLimitReached: true,
        })}
      />,
    )
    const root = container.firstElementChild as HTMLElement
    const track = container.querySelector<HTMLElement>('[data-slot="progress-track"]')
    const fill = container.querySelector<HTMLElement>('[data-slot="progress-fill"]')
    const badge = screen.getByText("Limit reached")
    const value = screen.getByText("0% left")

    expect(root.getAttribute("data-limit-reached")).toBe("true")
    expect(badge).toBeInTheDocument()
    expect(value.closest("span.tabular-nums")?.className).toContain("text-status-danger-text")
    expect(fill?.style.width).toBe("0%")
    expect(track?.className).toContain("bg-status-danger/[0.06]")
    expect(track?.className).toContain("ring-status-danger/45")
    expect(container.querySelector('[data-slot="progress-marker"]')).toBeNull()
  })

  it("highlights limit-reached rows clearly in used mode", () => {
    const { container } = render(
      <WidgetRow
        compact
        data={meter({
          used: 100,
          limit: 100,
          displayMode: "used",
          textValue: "100%",
          paceMarkerPercent: 45,
          isLimitReached: true,
        })}
      />,
    )
    const root = container.firstElementChild as HTMLElement
    const track = container.querySelector<HTMLElement>('[data-slot="progress-track"]')
    const fill = container.querySelector<HTMLElement>('[data-slot="progress-fill"]')
    const value = screen.getByText("100%")

    expect(root.getAttribute("data-limit-reached")).toBe("true")
    expect(screen.getByText("Limit reached")).toBeInTheDocument()
    expect(value.closest("span.tabular-nums")?.className).toContain("text-status-danger-text")
    expect(fill?.style.width).toBe("100%")
    expect(track?.className).toContain("bg-status-danger/[0.06]")
    expect(track?.className).toContain("ring-status-danger/45")
    expect(container.querySelector('[data-slot="progress-marker"]')).toBeNull()
  })
})
