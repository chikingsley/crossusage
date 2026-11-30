import { useCallback, useEffect, useRef, useState } from "react"
import type { MetricLine, PluginOutput } from "@/lib/plugin-types"
import type { PluginState } from "@/hooks/app/types"

type UseProbeStateArgs = {
  onProbeResult?: (output: PluginOutput) => void
}

function isRateLimitDegradedOutput(output: PluginOutput): boolean {
  if (output.lines.some((line) => line.type === "progress")) return false
  if (output.warning) return true
  return output.lines.some(
    (line) =>
      line.type === "badge" &&
      line.label === "Status" &&
      /rate limit/i.test(line.text),
  )
}

export function mergeDegradedProbeOutput(
  existing: PluginOutput | null | undefined,
  incoming: PluginOutput,
): PluginOutput {
  if (!existing) return incoming
  const prevProgress = existing.lines.filter((line) => line.type === "progress")
  if (prevProgress.length === 0 || !isRateLimitDegradedOutput(incoming)) {
    return incoming
  }

  const seenLabels = new Set(prevProgress.map((line) => line.label))
  const mergedLines: MetricLine[] = [...prevProgress]
  for (const line of incoming.lines) {
    if (
      (line.type === "badge" && line.label === "Status" && /rate limit/i.test(line.text)) ||
      line.label === "Note"
    ) {
      continue
    }
    if (!seenLabels.has(line.label)) {
      seenLabels.add(line.label)
      mergedLines.push(line)
    }
  }

  return {
    ...incoming,
    plan: incoming.plan ?? existing.plan,
    warning: undefined,
    lines: mergedLines,
  }
}

export function useProbeState({ onProbeResult }: UseProbeStateArgs) {
  const [pluginStates, setPluginStates] = useState<Record<string, PluginState>>({})

  const pluginStatesRef = useRef(pluginStates)
  useEffect(() => {
    pluginStatesRef.current = pluginStates
  }, [pluginStates])

  const manualRefreshIdsRef = useRef<Set<string>>(new Set())

  const updatePluginStates = useCallback(
    (
      updater: (
        previousStates: Record<string, PluginState>
      ) => Record<string, PluginState>
    ) => {
      const nextStates = updater(pluginStatesRef.current)
      pluginStatesRef.current = nextStates
      setPluginStates(nextStates)
    },
    []
  )

  const getErrorMessage = useCallback((output: PluginOutput) => {
    if (output.lines.length !== 1) return null
    const line = output.lines[0]
    if (line.type === "badge" && line.label === "Error") {
      return line.text || "Couldn't update data. Try again?"
    }
    return null
  }, [])

  const setLoadingForPlugins = useCallback((ids: string[]) => {
    updatePluginStates((prev) => {
      const next = { ...prev }
      for (const id of ids) {
        const existing = prev[id]
        next[id] = {
          data: existing?.data ?? null,
          loading: true,
          error: null,
          lastManualRefreshAt: existing?.lastManualRefreshAt ?? null,
          lastUpdatedAt: existing?.lastUpdatedAt ?? null,
        }
      }
      return next
    })
  }, [updatePluginStates])

  const setErrorForPlugins = useCallback((ids: string[], error: string) => {
    updatePluginStates((prev) => {
      const next = { ...prev }
      for (const id of ids) {
        const existing = prev[id]
        next[id] = {
          data: existing?.data ?? null,
          loading: false,
          error,
          lastManualRefreshAt: existing?.lastManualRefreshAt ?? null,
          lastUpdatedAt: existing?.lastUpdatedAt ?? null,
        }
      }
      return next
    })
  }, [updatePluginStates])

  /** Clears loading for ids still loading after `probe:batch-complete` (e.g. missed events during listener churn). */
  const finalizeStaleProbeLoading = useCallback((ids: string[]) => {
    setPluginStates((prev) => {
      let changed = false
      const next = { ...prev }
      for (const id of ids) {
        const s = prev[id]
        if (!s?.loading) continue
        changed = true
        const hasData = Boolean(s.data)
        next[id] = {
          ...s,
          loading: false,
          error: s.error ?? (hasData ? null : "Probe did not return data"),
        }
      }
      return changed ? next : prev
    })
  }, [])

  const handleProbeResult = useCallback(
    (output: PluginOutput) => {
      const errorMessage = getErrorMessage(output)
      const isManual = manualRefreshIdsRef.current.has(output.providerId)
      if (isManual) {
        manualRefreshIdsRef.current.delete(output.providerId)
      }

      const now = Date.now()
      let mergedOutput = output
      updatePluginStates((prev) => {
        const existing = prev[output.providerId]
        mergedOutput = errorMessage
          ? output
          : mergeDegradedProbeOutput(existing?.data, output)
        return {
          ...prev,
          [output.providerId]: {
            data: errorMessage ? (existing?.data ?? null) : mergedOutput,
            loading: false,
            error: errorMessage,
            lastManualRefreshAt: !errorMessage && isManual
              ? now
              : existing?.lastManualRefreshAt ?? null,
            lastUpdatedAt: errorMessage ? (existing?.lastUpdatedAt ?? null) : now,
          },
        }
      })

      onProbeResult?.(mergedOutput)
    },
    [getErrorMessage, onProbeResult, updatePluginStates]
  )

  return {
    pluginStates,
    pluginStatesRef,
    manualRefreshIdsRef,
    setLoadingForPlugins,
    setErrorForPlugins,
    finalizeStaleProbeLoading,
    handleProbeResult,
  }
}
