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

function formatRateValue(ratePct: number): string {
  if (!Number.isFinite(ratePct) || ratePct <= 0) return "0%"
  if (ratePct < 0.1) return "<0.1%"
  if (ratePct < 10) {
    const rounded = Math.round(ratePct * 10) / 10
    const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
    return `${text}%`
  }
  return `${Math.round(ratePct)}%`
}

export function formatRatePerUnit(ratePct: number, unit: RateUnit): string {
  const suffix = unit === "day" ? "/d" : "/h"
  return `${formatRateValue(ratePct)}${suffix}`
}

export function formatPaceComparisonText(forecast: PaceForecast): string {
  const unitLabel = forecast.rateUnit === "day" ? "per day" : "per hour"
  const nowRate = formatRateValue(forecast.currentRatePctPerUnit)
  const targetRate = formatRateValue(forecast.safeTargetRatePctPerUnit)
  return `Burning ${nowRate} ${unitLabel} (safe pace: ${targetRate} ${unitLabel})`
}

export type PaceTooltipData = {
  headline: string
  tone: PaceStatus | null
  markerLine: string
  deltaLine: string | null
  projectionLine: string | null
  rateLine: string | null
}

const ONE_HOUR_MS = 60 * 60 * 1000
const ONE_DAY_MS = 24 * ONE_HOUR_MS

function formatPeriodShort(periodDurationMs: number): string {
  if (periodDurationMs >= ONE_DAY_MS) {
    return `${Math.round(periodDurationMs / ONE_DAY_MS)}d`
  }
  if (periodDurationMs >= ONE_HOUR_MS) {
    return `${Math.round(periodDurationMs / ONE_HOUR_MS)}h`
  }
  return `${Math.max(1, Math.round(periodDurationMs / 60_000))}m`
}

export function buildPaceTooltipData({
  used,
  limit,
  displayMode,
  resetsAtMs,
  periodDurationMs,
  nowMs,
  timeFormatMode = "auto",
  paceResult,
  forecast,
}: {
  used: number
  limit: number
  displayMode: DisplayMode
  resetsAtMs: number
  periodDurationMs: number
  nowMs: number
  timeFormatMode?: TimeFormatMode
  paceResult: PaceResult | null
  forecast: PaceForecast | null
}): PaceTooltipData | null {
  if (
    !Number.isFinite(used) ||
    !Number.isFinite(limit) ||
    limit <= 0 ||
    !Number.isFinite(resetsAtMs) ||
    !Number.isFinite(periodDurationMs) ||
    periodDurationMs <= 0 ||
    !Number.isFinite(nowMs)
  ) {
    return null
  }

  const periodStartMs = resetsAtMs - periodDurationMs
  const elapsedMs = nowMs - periodStartMs
  const remainingMs = resetsAtMs - nowMs
  if (elapsedMs <= 0 || remainingMs <= 0) return null

  const elapsedFraction = Math.min(1, Math.max(0, elapsedMs / periodDurationMs))
  const elapsedPct = Math.round(elapsedFraction * 100)
  const remainingTimePct = 100 - elapsedPct
  const windowLabel = formatPeriodShort(periodDurationMs)
  const usedFraction = Math.min(1, Math.max(0, used / limit))
  const isLimitReached = used >= limit

  const markerLine =
    displayMode === "left"
      ? `White tick: ${remainingTimePct}% left (${elapsedPct}% of ${windowLabel} elapsed)`
      : `White tick: ${elapsedPct}% used (${elapsedPct}% of ${windowLabel} elapsed)`

  let headline: string
  let tone: PaceStatus | null
  if (isLimitReached) {
    headline = "Limit reached"
    tone = "behind"
  } else if (paceResult) {
    headline = getPaceStatusText(paceResult.status)
    tone = paceResult.status
  } else if (used === 0) {
    headline = displayMode === "left" ? "Full quota" : "No usage yet"
    tone = "ahead"
  } else {
    headline = "Window just started"
    tone = null
  }

  let deltaLine: string | null = null
  if (!isLimitReached) {
    const deltaPct = Math.round((elapsedFraction - usedFraction) * 100)
    if (deltaPct > 0) {
      deltaLine = `+${deltaPct}% ahead of even pace`
    } else if (deltaPct < 0) {
      deltaLine = `${Math.abs(deltaPct)}% behind even pace`
    } else {
      deltaLine = "Right on even pace"
    }
  }

  let projectionLine: string | null = null
  if (!isLimitReached && paceResult) {
    if (paceResult.status === "behind" && forecast?.projectedExhaustAtMs != null) {
      const when = formatProjectedExhaustLabel(forecast.projectedExhaustAtMs, nowMs, timeFormatMode)
      if (when) {
        const early = forecast.earlyByMs != null ? formatCompactDuration(forecast.earlyByMs) : null
        projectionLine = early ? `Runs out ${when} (${early} early)` : `Runs out ${when}`
      }
    }
    if (!projectionLine) {
      const detail = buildPaceDetailText({
        paceResult,
        used,
        limit,
        periodDurationMs,
        resetsAtMs,
        nowMs,
        displayMode,
      })
      if (detail) {
        projectionLine = paceResult.status === "behind" ? detail : `Projected: ${detail}`
      }
    }
  }

  let rateLine: string | null = null
  if (!isLimitReached) {
    if (forecast) {
      const current = formatRatePerUnit(forecast.currentRatePctPerUnit, forecast.rateUnit)
      if (forecast.safeTargetRatePctPerUnit <= 100) {
        const safe = formatRatePerUnit(forecast.safeTargetRatePctPerUnit, forecast.rateUnit)
        rateLine = `Pace: ${current} · Safe: ${safe}`
      } else {
        rateLine = `Pace: ${current}`
      }
    } else if (used === 0) {
      const rateUnit: RateUnit = periodDurationMs > ONE_DAY_MS ? "day" : "hour"
      const unitMs = rateUnit === "day" ? ONE_DAY_MS : ONE_HOUR_MS
      const safeRate = (100 / remainingMs) * unitMs
      const zero = formatRatePerUnit(0, rateUnit)
      if (safeRate <= 100) {
        rateLine = `Pace: ${zero} · Safe: ${formatRatePerUnit(safeRate, rateUnit)}`
      } else {
        rateLine = `Pace: ${zero}`
      }
    }
  }

  return {
    headline,
    tone,
    markerLine,
    deltaLine,
    projectionLine,
    rateLine,
  }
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
