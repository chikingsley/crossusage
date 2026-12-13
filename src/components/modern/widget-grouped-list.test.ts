import { createElement } from "react"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { WidgetGroupedList, buildProviderWidgetGroups } from "@/components/modern/widget-grouped-list"
import { metricId } from "@/lib/metric-id"
import type { PluginMeta } from "@/lib/plugin-types"
import type { WidgetData } from "@/lib/widget-data"

describe("buildProviderWidgetGroups", () => {
  const cursorMeta: PluginMeta = {
    id: "cursor:work",
    baseProviderId: "cursor",
    instanceLabel: "Work",
    name: "Cursor (Work)",
    iconUrl: "",
    lines: [],
    primaryCandidates: [],
  }

  it("groups metrics for provider account instances", () => {
    const credits = metricId("cursor:work", "Credits")
    const groups = buildProviderWidgetGroups({
      placedMetricIds: [credits],
      providerOrder: ["cursor", "cursor:work"],
      metricOrderByProvider: {},
      widgetDataById: new Map(),
      getMeta: (id) => (id === "cursor:work" ? cursorMeta : undefined),
    })

    expect(groups).toHaveLength(1)
    expect(groups[0]?.pluginId).toBe("cursor:work")
    expect(groups[0]?.name).toBe("Cursor")
    expect(groups[0]?.instanceLabel).toBe("Work")
    expect(groups[0]?.metrics).toHaveLength(1)
  })

  it("omits placeholder rows for missing metrics when live metrics exist for the provider", () => {
    const liveWeeklyId = metricId("codex", "Weekly")
    const deadSparkId = metricId("codex", "Spark Weekly")
    const codexMeta: PluginMeta = {
      id: "codex",
      name: "Codex",
      iconUrl: "",
      lines: [],
      primaryCandidates: [],
    }
    const weeklyMetric: WidgetData = {
      metricId: liveWeeklyId,
      label: "Weekly",
      displayName: "Codex",
      kind: "progress",
      bounded: true,
      used: 100,
      limit: 100,
      resetsAt: null,
      periodDurationMs: null,
      textValue: "100%",
      textSecondary: null,
      paceStatus: null,
      paceDetail: null,
      isLimitReached: false,
    }
    const groups = buildProviderWidgetGroups({
      placedMetricIds: [liveWeeklyId, deadSparkId],
      providerOrder: ["codex"],
      metricOrderByProvider: {},
      widgetDataById: new Map([[liveWeeklyId, weeklyMetric]]),
      getMeta: (id) => (id === "codex" ? codexMeta : undefined),
    })

    expect(groups).toHaveLength(1)
    expect(groups[0]?.metrics.map((m) => m.label)).toEqual(["Weekly"])
  })

  it("renders provider cards without a top Burning Fast summary box even when metrics burn fast", () => {
    const burningMetric: WidgetData = {
      metricId: "opencode-go::Monthly",
      label: "Monthly",
      displayName: "OpenCode Go",
      kind: "progress",
      bounded: true,
      used: 73,
      limit: 100,
      resetsAt: null,
      periodDurationMs: null,
      textValue: "27% left",
      textSecondary: "Resets in 16d",
      paceStatus: "behind",
      paceDetail: null,
      isBurningFast: true,
      burningFastSummary: "Runs out Thu 10:00 PM (12d early)",
      projectedExhaustAtMs: 1000,
      isLimitReached: false,
    }

    render(
      createElement(WidgetGroupedList, {
        groups: [
          {
            pluginId: "opencode-go",
            name: "OpenCode Go",
            metrics: [burningMetric],
          },
        ],
      }),
    )

    expect(screen.queryByRole("region", { name: "Burning Fast" })).toBeNull()
    expect(screen.queryByText("Burning Fast")).toBeNull()
    expect(screen.getByText("OpenCode Go")).toBeInTheDocument()
    expect(screen.getByText("Monthly")).toBeInTheDocument()
    expect(screen.getByText("Burning fast")).toBeInTheDocument()
  })
})
