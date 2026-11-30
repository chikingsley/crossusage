import { describe, expect, it } from "vitest"
import { buildMetricDescriptors } from "@/lib/metric-registry"
import type { PluginMeta } from "@/lib/plugin-types"
import type { PluginSettings } from "@/lib/settings"

describe("buildMetricDescriptors", () => {
  const codexMeta: PluginMeta = {
    id: "codex",
    name: "Codex",
    iconUrl: "",
    lines: [
      { type: "progress", label: "Session", scope: "overview", primaryOrder: 1 },
      { type: "progress", label: "Weekly", scope: "overview" },
      { type: "progress", label: "Spark", scope: "detail" },
      { type: "progress", label: "Spark Weekly", scope: "detail" },
      { type: "text", label: "Rate Limit Resets", scope: "detail" },
    ],
    primaryCandidates: ["Session", "Weekly"],
  }

  const settings: PluginSettings = {
    order: ["codex"],
    disabled: [],
  }

  it("falls back to static manifest lines before live probe data arrives", () => {
    const descriptors = buildMetricDescriptors([codexMeta], settings, {
      codex: { data: null },
    })
    expect(descriptors.map((d) => d.lineLabel)).toEqual([
      "Session",
      "Weekly",
      "Spark",
      "Spark Weekly",
      "Rate Limit Resets",
    ])
  })

  it("filters out dead manifest-only lines once live probe data exists", () => {
    const descriptors = buildMetricDescriptors([codexMeta], settings, {
      codex: {
        data: {
          providerId: "codex",
          displayName: "Codex",
          iconUrl: "",
          lines: [
            {
              type: "progress",
              label: "Weekly",
              used: 100,
              limit: 100,
              format: { kind: "percent" },
            },
            {
              type: "text",
              label: "Rate Limit Resets",
              value: "1 available",
            },
            {
              type: "text",
              label: "gpt-6-astra",
              value: "100%",
            },
          ],
        },
      },
    })

    expect(descriptors.map((d) => d.lineLabel)).toEqual([
      "Weekly",
      "Rate Limit Resets",
      "gpt-6-astra",
    ])
    expect(descriptors[0]?.manifest.scope).toBe("overview")
    expect(descriptors[0]?.runtimeOnly).toBeUndefined()
    expect(descriptors[2]?.runtimeOnly).toBe(true)
  })
})
