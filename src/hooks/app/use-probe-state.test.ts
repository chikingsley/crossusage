import { renderHook, act } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { mergeDegradedProbeOutput, useProbeState } from "@/hooks/app/use-probe-state"
import type { PluginOutput } from "@/lib/plugin-types"

function sampleClaudeOutput(weeklyUsed: number): PluginOutput {
  return {
    providerId: "claude",
    displayName: "Claude",
    plan: "Max",
    iconUrl: "icon.svg",
    lines: [
      {
        type: "progress",
        label: "Weekly",
        used: weeklyUsed,
        limit: 100,
        format: { kind: "percent" },
      },
      {
        type: "progress",
        label: "Fable",
        used: 100,
        limit: 100,
        format: { kind: "percent" },
      },
      { type: "text", label: "Today", value: "$1.83" },
    ],
  }
}

describe("useProbeState", () => {
  it("updates pluginStatesRef synchronously when marking plugins loading", () => {
    const { result } = renderHook(() => useProbeState({}))

    let loadingImmediatelyAfterSet: boolean | undefined
    act(() => {
      result.current.setLoadingForPlugins(["codex"])
      loadingImmediatelyAfterSet =
        result.current.pluginStatesRef.current.codex?.loading
    })

    expect(loadingImmediatelyAfterSet).toBe(true)
    expect(result.current.pluginStates.codex?.loading).toBe(true)
  })

  it("preserves prior Weekly and Fable progress lines when a probe comes back rate-limited", () => {
    const { result } = renderHook(() => useProbeState({}))
    const initial = sampleClaudeOutput(54)

    act(() => {
      result.current.handleProbeResult(initial)
    })

    const rateLimited: PluginOutput = {
      providerId: "claude",
      displayName: "Claude",
      plan: "Max",
      warning: "Updates blocked by Anthropic — retry in ~now",
      iconUrl: "icon.svg",
      lines: [
        { type: "badge", label: "Status", text: "Rate limited, retry in ~now" },
        { type: "text", label: "Today", value: "$2.05" },
        { type: "text", label: "Note", value: "Live usage rate limited" },
      ],
    }

    act(() => {
      result.current.handleProbeResult(rateLimited)
    })

    const saved = result.current.pluginStates.claude?.data
    expect(saved?.warning).toBeUndefined()
    expect(saved?.lines.map((l) => l.label)).toEqual(["Weekly", "Fable", "Today"])
  })

  it("replaces progress lines normally when fresh progress values arrive", () => {
    const merged = mergeDegradedProbeOutput(sampleClaudeOutput(54), sampleClaudeOutput(61))
    expect(merged.lines[0]).toMatchObject({ type: "progress", label: "Weekly", used: 61 })
  })
})
