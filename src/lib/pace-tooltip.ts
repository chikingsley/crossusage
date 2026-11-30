import type { PaceForecast, PaceResult, PaceStatus, RateUnit } from "@/lib/pace-status"
import type { ProgressFormat } from "@/lib/plugin-types"
import type { DisplayMode, TimeFormatMode } from "@/lib/settings"
import i18n from "@/i18n"
import { formatMoney } from "@/lib/locale-format"
import { formatCountNumber } from "@/lib/utils"

function t(key: string, options?: Record<string, unknown>): string {
  return i18n.t(key, options)
}

export function getPaceStatusText(status: PaceStatus): string {
  if (status === "ahead") return t("pace.plentyOfRoom")
  if (status === "on-track") return t("pace.rightOnTarget")
  return t("pace.willRunOut")
}

export function formatCompactDuration(deltaMs: number): string | null {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return null
  const totalSeconds = Math.floor(deltaMs / 1000)
  const totalMinutes = Math.floor(totalSeconds / 60)
  const totalHours = Math.floor(totalMinutes / 60)
  const days = Math.floor(totalHours / 24)
  const hours = totalHours % 24
  const minutes = totalMinutes % 60

  if (days > 0) return t("pace.durationDaysHours", { days, hours })
  if (totalHours > 0) return t("pace.durationHoursMinutes", { hours: totalHours, minutes })
  if (totalMinutes > 0) return t("pace.durationMinutes", { minutes: totalMinutes })
  return t("pace.underOneMinute")
}

function getRunsOutDurationText({
  paceResult,
  used,
  limit,
  periodDurationMs,
  resetsAtMs,
  nowMs,
}: {
  paceResult: PaceResult | null
  used: number
  limit: number
  periodDurationMs: number
  resetsAtMs: number
  nowMs: number
}): string | null {
  if (!paceResult || paceResult.status !== "behind") return null
  const rate = paceResult.projectedUsage / periodDurationMs
  if (rate <= 0) return null
  const etaMs = (limit - used) / rate
  const remainingMs = resetsAtMs - nowMs
  if (etaMs <= 0 || etaMs >= remainingMs) return null
  return formatCompactDuration(etaMs)
}

/**
 * ETA text for when usage will hit the limit, e.g. "Runs out in 4d 5h".
 * Returns null if not behind pace or ETA can't be computed.
 */
export function formatRunsOutText({
  paceResult,
  used,
  limit,
  periodDurationMs,
  resetsAtMs,
  nowMs,
}: {
  paceResult: PaceResult | null
  used: number
  limit: number
  periodDurationMs: number
  resetsAtMs: number
  nowMs: number
}): string | null {
  const durationText = getRunsOutDurationText({ paceResult, used, limit, periodDurationMs, resetsAtMs, nowMs })
  return durationText ? t("pace.runsOutIn", { duration: durationText }) : null
}

export function buildPaceDetailText({
  paceResult,
  used,
  limit,
  periodDurationMs,
  resetsAtMs,
  nowMs,
  displayMode,
}: {
  paceResult: PaceResult | null
  used: number
  limit: number
  periodDurationMs: number
  resetsAtMs: number
  nowMs: number
  displayMode: DisplayMode
}): string | null {
  if (!paceResult || !Number.isFinite(limit) || limit <= 0 || paceResult.projectedUsage === 0) return null

  if (paceResult.status === "behind") {
    const durationText = getRunsOutDurationText({ paceResult, used, limit, periodDurationMs, resetsAtMs, nowMs })
    if (durationText) return t("pace.limitIn", { duration: durationText })
  }

  const projectedPercent = Math.min(100, Math.round((paceResult.projectedUsage / limit) * 100))
  const shownPercent = displayMode === "left" ? 100 - projectedPercent : projectedPercent
  const suffix = displayMode === "left" ? t("pace.leftAtReset") : t("pace.usedAtReset")
  return `${shownPercent}% ${suffix}`
}

export function formatDeficitText(
  deficit: number,
  format: ProgressFormat,
  displayMode: DisplayMode
): string | null {
  if (!Number.isFinite(deficit) || deficit <= 0) return null

  const suffix = displayMode === "left" ? t("pace.short") : t("pace.inDeficit")
  if (format.kind === "percent") {
    const roundedPercent = Math.round(deficit)
    return roundedPercent > 0 ? `${roundedPercent}% ${suffix}` : null
  }

  const roundedToCents = Math.round(deficit * 100) / 100
  if (roundedToCents <= 0) return null

  if (format.kind === "dollars") {
    return `${formatMoney(roundedToCents, { sourceCurrency: "USD" })} ${suffix}`
  }
  return `${formatCountNumber(roundedToCents)} ${format.suffix} ${suffix}`
}

function getLocalDayDiff(targetMs: number, nowMs: number): number {
  const target = new Date(targetMs)
  const now = new Date(nowMs)
  const targetDay = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate())
  const nowDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((targetDay - nowDay) / 86_400_000)
}

function formatClock(timestampMs: number, mode: TimeFormatMode): string {
  const opts: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" }
  if (mode === "12h") opts.hour12 = true
  else if (mode === "24h") opts.hour12 = false
  return new Intl.DateTimeFormat(undefined, opts).format(timestampMs)
}

/**
 * Formats an exact exhaustion timestamp like "Today 7:20 PM", "Tomorrow 7:20 PM",
 * "Mon 7:20 PM", or "Dec 12, 7:20 PM".
 */
export function formatProjectedExhaustLabel(
  projectedExhaustAtMs: number,
  nowMs: number,
  timeFormatMode: TimeFormatMode = "auto",
): string | null {
  if (!Number.isFinite(projectedExhaustAtMs) || !Number.isFinite(nowMs)) return null
  const timeText = formatClock(projectedExhaustAtMs, timeFormatMode)
  const dayDiff = getLocalDayDiff(projectedExhaustAtMs, nowMs)
  if (dayDiff <= 0) return `Today ${timeText}`
  if (dayDiff === 1) return `Tomorrow ${timeText}`
  if (dayDiff < 7) {
    const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" }).format(
      projectedExhaustAtMs,
    )
    return `${weekday} ${timeText}`
  }
  const monthDay = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(
    projectedExhaustAtMs,
  )
  return `${monthDay}, ${timeText}`
}

export function formatRatePerUnit(ratePct: number, unit: RateUnit): string {
  const suffix = unit === "day" ? "%/d" : "%/h"
  if (!Number.isFinite(ratePct) || ratePct <= 0) return `0${suffix}`
  if (ratePct < 0.1) return `<0.1${suffix}`
  if (ratePct < 10) {
    const rounded = Math.round(ratePct * 10) / 10
    const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
    return `${text}${suffix}`
  }
  return `${Math.round(ratePct)}${suffix}`
}

export function formatPaceComparisonText(forecast: PaceForecast): string {
  const unitSuffix = forecast.rateUnit === "day" ? "%/day" : "%/hr"
  const formatLong = (rate: number) => {
    if (!Number.isFinite(rate) || rate <= 0) return `0${unitSuffix}`
    if (rate < 0.1) return `<0.1${unitSuffix}`
    if (rate < 10) {
      const rounded = Math.round(rate * 10) / 10
      const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
      return `${text}${unitSuffix}`
    }
    return `${Math.round(rate)}${unitSuffix}`
  }
  const nowRate = formatLong(forecast.currentRatePctPerUnit)
  const targetRate = formatLong(forecast.safeTargetRatePctPerUnit)
  return `Pace ${nowRate} vs ${targetRate} safe target`
}

export function formatBurningFastInlineSummary({
  forecast,
  nowMs,
  timeFormatMode = "auto",
}: {
  forecast: PaceForecast | null
  nowMs: number
  timeFormatMode?: TimeFormatMode
}): string | null {
  if (!forecast || !forecast.isBurningFast || forecast.projectedExhaustAtMs == null) return null
  const when = formatProjectedExhaustLabel(forecast.projectedExhaustAtMs, nowMs, timeFormatMode)
  if (!when) return null
  const early = forecast.earlyByMs != null ? formatCompactDuration(forecast.earlyByMs) : null
  return early
    ? `Runs out ${when} (${early} early)`
    : `Runs out ${when}`
}
