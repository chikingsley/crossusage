export type PaceStatus = "ahead" | "on-track" | "behind"
export type RateUnit = "hour" | "day"

export type PaceResult = {
  status: PaceStatus
  /** Projected usage at end of period (same unit as used/limit) */
  projectedUsage: number
}

export type PaceForecast = PaceResult & {
  elapsedFraction: number
  isBurningFast: boolean
  isUseItOrLoseIt: boolean
  projectedExhaustAtMs: number | null
  earlyByMs: number | null
  rateUnit: RateUnit
  /** Current burn rate in % of limit per rateUnit */
  currentRatePctPerUnit: number
  /** Safe target rate in % of limit per rateUnit to last until reset */
  safeTargetRatePctPerUnit: number
}

const ONE_HOUR_MS = 60 * 60 * 1000
const ONE_DAY_MS = 24 * ONE_HOUR_MS

/** Minimum elapsed time before burn-rate projection is meaningful. */
export function minimumElapsedMs(periodDurationMs: number): number {
  if (!Number.isFinite(periodDurationMs) || periodDurationMs <= 0) return 60_000
  return Math.max(60_000, periodDurationMs * 0.01)
}

/**
 * Slightly stricter warm-up guard for inline "Burning Fast" alerts so a fresh
 * weekly/monthly window doesn't cry wolf after the first few minutes.
 */
export function burningFastMinimumElapsedMs(periodDurationMs: number): number {
  if (!Number.isFinite(periodDurationMs) || periodDurationMs <= 0) return 15 * 60_000
  if (periodDurationMs > ONE_DAY_MS) {
    return Math.max(ONE_DAY_MS, periodDurationMs * 0.15)
  }
  return Math.max(15 * 60_000, periodDurationMs * 0.05)
}

/**
 * A rolling window whose reset is still (nearly) a full period away has not started yet.
 */
export function isFreshUsageWindow(
  resetsAtMs: number,
  periodDurationMs: number,
  nowMs: number
): boolean {
  if (!Number.isFinite(resetsAtMs) || !Number.isFinite(periodDurationMs) || periodDurationMs <= 0) {
    return false
  }
  if (!Number.isFinite(nowMs) || nowMs >= resetsAtMs) return false
  const graceMs = minimumElapsedMs(periodDurationMs)
  return resetsAtMs - nowMs >= periodDurationMs - graceMs
}

/**
 * Calculate pace status based on current usage rate vs. period duration.
 */
export function calculatePaceStatus(
  used: number,
  limit: number,
  resetsAtMs: number,
  periodDurationMs: number,
  nowMs: number
): PaceResult | null {
  if (
    !Number.isFinite(used) ||
    !Number.isFinite(limit) ||
    !Number.isFinite(resetsAtMs) ||
    !Number.isFinite(periodDurationMs) ||
    !Number.isFinite(nowMs)
  ) {
    return null
  }

  if (limit <= 0 || periodDurationMs <= 0 || used <= 0) return null

  const periodStartMs = resetsAtMs - periodDurationMs
  const elapsedMs = nowMs - periodStartMs
  if (elapsedMs <= 0 || nowMs >= resetsAtMs) return null

  const minElapsed = minimumElapsedMs(periodDurationMs)
  if (elapsedMs < minElapsed) return null

  const usageRate = used / elapsedMs
  const projectedUsage = usageRate * periodDurationMs

  // Already at/over limit = definitionally behind (skip minimum-elapsed threshold)
  if (used >= limit) return { status: "behind", projectedUsage }

  // Normal classification
  let status: PaceStatus
  if (projectedUsage <= limit * 0.8) {
    status = "ahead"
  } else if (projectedUsage <= limit) {
    status = "on-track"
  } else {
    status = "behind"
  }

  return { status, projectedUsage }
}

/**
 * How much usage exceeds the ideal linear pace (same unit as used/limit).
 * Returns positive deficit or null when ahead/on-pace/incalculable.
 */
export function calculateDeficit(
  used: number,
  limit: number,
  resetsAtMs: number,
  periodDurationMs: number,
  nowMs: number
): number | null {
  if (
    !Number.isFinite(used) ||
    !Number.isFinite(limit) ||
    !Number.isFinite(resetsAtMs) ||
    !Number.isFinite(periodDurationMs) ||
    !Number.isFinite(nowMs)
  ) {
    return null
  }
  if (limit <= 0 || periodDurationMs <= 0) return null

  const periodStartMs = resetsAtMs - periodDurationMs
  const elapsedMs = nowMs - periodStartMs
  if (elapsedMs <= 0 || nowMs >= resetsAtMs) return null

  const minElapsed = minimumElapsedMs(periodDurationMs)
  if (elapsedMs < minElapsed && used < limit) return null

  const elapsedFraction = elapsedMs / periodDurationMs
  const expectedUsage = elapsedFraction * limit
  const deficit = used - expectedUsage
  return deficit > 0 ? deficit : null
}

/** Round reset timestamps to the nearest minute so sub-minute jitter does not re-fire alerts. */
export function stableResetKeyMs(resetsAtMs: number): number {
  if (!Number.isFinite(resetsAtMs)) return resetsAtMs
  return Math.round(resetsAtMs / 60_000) * 60_000
}

/**
 * Detailed pace forecast with exact exhaustion timestamp, early-exhaust delta,
 * current vs. safe target burn rate, and Use-It-or-Lose-It detection.
 */
export function calculatePaceForecast(
  used: number,
  limit: number,
  resetsAtMs: number,
  periodDurationMs: number,
  nowMs: number,
): PaceForecast | null {
  if (
    !Number.isFinite(used) ||
    !Number.isFinite(limit) ||
    !Number.isFinite(resetsAtMs) ||
    !Number.isFinite(periodDurationMs) ||
    !Number.isFinite(nowMs)
  ) {
    return null
  }
  if (limit <= 0 || periodDurationMs <= 0 || used < 0) return null

  const periodStartMs = resetsAtMs - periodDurationMs
  const elapsedMs = nowMs - periodStartMs
  const remainingMs = resetsAtMs - nowMs
  if (elapsedMs <= 0 || remainingMs <= 0) return null

  const elapsedFraction = Math.min(1, Math.max(0, elapsedMs / periodDurationMs))
  const rateUnit: RateUnit = periodDurationMs > ONE_DAY_MS ? "day" : "hour"
  const unitMs = rateUnit === "day" ? ONE_DAY_MS : ONE_HOUR_MS

  // Even at 0% used, flag Use-It-or-Lose-It when >= 75% of a >=24h window has passed.
  if (used === 0) {
    if (periodDurationMs < ONE_DAY_MS || elapsedFraction < 0.75) return null
    const safeTargetRatePctPerUnit = (100 / remainingMs) * unitMs
    return {
      status: "ahead",
      projectedUsage: 0,
      elapsedFraction,
      isBurningFast: false,
      isUseItOrLoseIt: true,
      projectedExhaustAtMs: null,
      earlyByMs: null,
      rateUnit,
      currentRatePctPerUnit: 0,
      safeTargetRatePctPerUnit,
    }
  }

  const pace = calculatePaceStatus(used, limit, resetsAtMs, periodDurationMs, nowMs)
  if (!pace) return null

  const usageRatePerMs = used / elapsedMs
  const currentRatePctPerUnit = (usageRatePerMs * unitMs / limit) * 100
  const remainingQuota = Math.max(0, limit - used)
  const safeTargetRatePctPerUnit = ((remainingQuota / remainingMs) * unitMs / limit) * 100

  let projectedExhaustAtMs: number | null = null
  let earlyByMs: number | null = null
  if (pace.status === "behind" && used < limit && usageRatePerMs > 0) {
    const etaMs = remainingQuota / usageRatePerMs
    if (Number.isFinite(etaMs) && etaMs > 0 && etaMs < remainingMs) {
      projectedExhaustAtMs = nowMs + etaMs
      earlyByMs = remainingMs - etaMs
    }
  }

  const isBurningFast =
    pace.status === "behind" &&
    used < limit &&
    used / limit >= 0.2 &&
    elapsedMs >= burningFastMinimumElapsedMs(periodDurationMs) &&
    projectedExhaustAtMs !== null

  const isUseItOrLoseIt =
    periodDurationMs >= ONE_DAY_MS &&
    elapsedFraction >= 0.75 &&
    used < limit &&
    pace.projectedUsage <= limit * 0.5

  return {
    status: pace.status,
    projectedUsage: pace.projectedUsage,
    elapsedFraction,
    isBurningFast,
    isUseItOrLoseIt,
    projectedExhaustAtMs,
    earlyByMs,
    rateUnit,
    currentRatePctPerUnit,
    safeTargetRatePctPerUnit,
  }
}
