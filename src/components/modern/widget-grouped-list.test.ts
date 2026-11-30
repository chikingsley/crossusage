import { describe, expect, it } from "vitest"
import { buildProviderWidgetGroups, collectBurningFastMetrics } from "@/components/modern/widget-grouped-list"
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

  it("collects and sorts Burning Fast metrics by earliest exhaustion", () => {
    const makeMetric = (id: string, label: string, isBurningFast: boolean, projectedExhaustAtMs: number | null, isLimitReached = false): WidgetData => ({
      metricId: id,
      label,
      displayName: label,
      kind: "progress",
      bounded: true,
      used: isLimitReached ? 100 : 70,
      limit: 100,
      resetsAt: null,
      periodDurationMs: null,
      textValue: isLimitReached ? "100%" : "70%",
      textSecondary: null,
      paceStatus: "behind",
      paceDetail: null,
      isBurningFast,
      projectedExhaustAtMs,
      isLimitReached,
    })

    const collected = collectBurningFastMetrics([
      {
        pluginId: "claude",
        name: "Claude",
        metrics: [
          makeMetric("claude:Weekly", "Weekly", true, 2000),
          makeMetric("claude:Fable", "Fable", true, 500, true), // used up -> excluded
        ],
      },
      {
        pluginId: "antigravity-cli",
        name: "Antigravity CLI",
        metrics: [
          makeMetric("antigravity-cli:Weekly", "Weekly", true, 1000),
          makeMetric("antigravity-cli:Session", "Session", false, null),
        ],
      },
    ])

    expect(collected.map((item) => item.metric.metricId)).toEqual([
      "antigravity-cli:Weekly",
      "claude:Weekly",
    ])
  })
})
