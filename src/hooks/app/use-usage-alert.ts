import { useCallback, useRef } from "react"
import { convertFileSrc } from "@tauri-apps/api/core"
import type { PluginOutput } from "@/lib/plugin-types"
import { calculatePaceForecast, calculatePaceStatus, stableResetKeyMs } from "@/lib/pace-status"
import { formatCompactDuration, formatProjectedExhaustLabel } from "@/lib/pace-tooltip"
import { sendNotificationAsync } from "@/lib/notification"
import { resolvePrimaryProgressLine } from "@/lib/primary-progress-line"
import { useAppPluginStore } from "@/stores/app-plugin-store"
import { useAppPreferencesStore } from "@/stores/app-preferences-store"

export function useUsageAlert() {
  const {
    usageAlertEnabled,
    usageAlertThreshold,
    customUsageAlertThreshold,
    usageAlertSound,
    usagePaceAlertEnabled,
    preferMenubarWeeklyLimit,
    timeFormatMode,
  } = useAppPreferencesStore()

  const { pluginsMeta, pluginSettings } = useAppPluginStore()

  const lowRemainingNotifiedRef = useRef<Record<string, boolean>>({})
  const paceNotifiedRef = useRef<Record<string, number>>({})
  const useItOrLoseItNotifiedRef = useRef<Record<string, number>>({})

  const sendAlert = useCallback(
    (providerId: string, _displayName: string, body: string) => {
      const meta = pluginsMeta.find((plugin) => plugin.id === providerId)
      const iconFilePath = meta?.iconFilePath

      void sendNotificationAsync({
        title: "Usage Alert",
        body,
        sound: usageAlertSound,
        ...(iconFilePath
          ? { attachments: [{ id: "icon", url: convertFileSrc(iconFilePath) }] }
          : {}),
      }).catch((error) => {
        console.error("Failed to send usage alert notification:", error)
      })
    },
    [pluginsMeta, usageAlertSound],
  )

  const checkUsageAlert = useCallback(
    (output: PluginOutput) => {
      if (!usageAlertEnabled) return
      if (!pluginSettings) return

      const instanceId = output.providerId
      const meta = pluginsMeta.find((p) => p.id === instanceId)
      if (!meta) return

      const primary = resolvePrimaryProgressLine({
        meta,
        data: output,
        pluginSettings,
        instanceId,
        preferWeeklyLimit: preferMenubarWeeklyLimit,
      })

      if (!primary) return
      if (!Number.isFinite(primary.used) || !Number.isFinite(primary.limit)) return
      if (primary.limit <= 0) return

      const displayName = output.displayName
      const lineLabel = primary.label

      if (primary.format?.kind === "percent") {
        const usedPercent = (primary.used / primary.limit) * 100
        const remaining = 100 - usedPercent
        const effectiveThreshold =
          usageAlertThreshold === "custom" ? customUsageAlertThreshold : usageAlertThreshold

        if (effectiveThreshold != null) {
          if (remaining > effectiveThreshold) {
            lowRemainingNotifiedRef.current[instanceId] = false
          } else if (!lowRemainingNotifiedRef.current[instanceId]) {
            lowRemainingNotifiedRef.current[instanceId] = true
            sendAlert(
              instanceId,
              displayName,
              `Less than ${effectiveThreshold}% remaining on ${displayName} (${lineLabel})`,
            )
          }
        }

        if (usagePaceAlertEnabled) {
          const resetsAtMs = primary.resetsAt ? Date.parse(primary.resetsAt) : NaN
          const periodDurationMs = primary.periodDurationMs
          const resetKey = stableResetKeyMs(resetsAtMs)
          const paceKey = `${instanceId}:${resetKey}:pace`
          const useItKey = `${instanceId}:${resetKey}:useItOrLoseIt`

          if (
            Number.isFinite(resetsAtMs) &&
            periodDurationMs != null &&
            periodDurationMs > 0
          ) {
            const nowMs = Date.now()
            const pace = calculatePaceStatus(
              primary.used,
              primary.limit,
              resetsAtMs,
              periodDurationMs,
              nowMs,
            )
            const forecast = calculatePaceForecast(
              primary.used,
              primary.limit,
              resetsAtMs,
              periodDurationMs,
              nowMs,
            )
            // Start a new alert window only once the old reset has passed (#1660).
            const prevNotifiedReset = paceNotifiedRef.current[paceKey]
            const alreadyNotifiedThisWindow =
              prevNotifiedReset !== undefined && nowMs < prevNotifiedReset

            if (pace?.status === "behind" && !alreadyNotifiedThisWindow) {
              paceNotifiedRef.current[paceKey] = resetsAtMs
              const when =
                forecast?.projectedExhaustAtMs != null
                  ? formatProjectedExhaustLabel(forecast.projectedExhaustAtMs, nowMs, timeFormatMode)
                  : null
              const early =
                forecast?.earlyByMs != null ? formatCompactDuration(forecast.earlyByMs) : null
              const etaSuffix =
                when && early
                  ? ` (${when}, ${early} early)`
                  : when
                    ? ` (${when})`
                    : ""
              sendAlert(
                instanceId,
                displayName,
                `Burning fast: ${displayName} (${lineLabel}) — projected to run out before reset${etaSuffix}`,
              )
            }

            const prevUseItReset = useItOrLoseItNotifiedRef.current[useItKey]
            const alreadyNotifiedUseIt =
              prevUseItReset !== undefined && nowMs < prevUseItReset
            if (forecast?.isUseItOrLoseIt && !alreadyNotifiedUseIt) {
              useItOrLoseItNotifiedRef.current[useItKey] = resetsAtMs
              const remainingPct = Math.max(0, Math.round(remaining))
              const leftDuration = formatCompactDuration(resetsAtMs - nowMs)
              sendAlert(
                instanceId,
                displayName,
                `Use it or lose it: ${displayName} (${lineLabel}) has ${remainingPct}% left${leftDuration ? ` with ${leftDuration} until reset` : ""}`,
              )
            }
          }
        }
      }
    },
    [
      customUsageAlertThreshold,
      pluginSettings,
      pluginsMeta,
      preferMenubarWeeklyLimit,
      sendAlert,
      timeFormatMode,
      usageAlertEnabled,
      usageAlertThreshold,
      usagePaceAlertEnabled,
    ],
  )

  return { checkUsageAlert }
}
