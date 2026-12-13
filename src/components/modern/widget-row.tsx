import type { ReactNode } from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { RateLimitResetsValue } from "@/components/rate-limit-resets-popover"
import { UsageSparkline } from "@/components/usage-sparkline"
import type { WidgetData } from "@/lib/widget-data"
import { displayMeterFraction, meterFraction } from "@/lib/widget-data"
import type { PaceStatus } from "@/lib/pace-status"
import { useDarkMode } from "@/hooks/use-dark-mode"
import { getRelativeLuminance } from "@/lib/color"
import { formatMoney } from "@/lib/locale-format"
import { cn } from "@/lib/utils"
import { MotionNumber } from "@/components/motion-number"

const PACE_FILL: Record<PaceStatus, string> = {
  ahead: "bg-status-ok",
  "on-track": "bg-status-warn",
  behind: "bg-status-danger",
}

const EXPIRY_DOT: Record<string, string> = {
  normal: "bg-blue-500",
  warning: "bg-status-warn",
  critical: "bg-status-danger",
}

const SPEND_LABELS = new Set(["today", "yesterday", "last 30 days"])

type WidgetRowProps = {
  data: WidgetData
  compact?: boolean
  className?: string
  onRefreshPlugin?: (pluginId: string) => void
}

function resolveReadableColor(color: string | undefined, isDark: boolean): string | undefined {
  if (!color) return undefined
  if (isDark && getRelativeLuminance(color) < 0.15) return undefined
  return color
}

function TextValue({ data, compact, onRefreshPlugin }: WidgetRowProps) {
  const isResets = data.label === "Rate Limit Resets"
  const showBreakdown =
    Boolean(data.modelBreakdown?.length) &&
    SPEND_LABELS.has(data.label.trim().toLowerCase())

  let valueNode: ReactNode = (
    <span
      className={cn(
        "font-medium tabular-nums shrink-0",
        data.loading && "text-muted-foreground animate-pulse",
      )}
    >
      {data.textValue}
    </span>
  )

  if (isResets) {
    valueNode = (
      <RateLimitResetsValue
        countLabel={data.textValue ?? "0 available"}
        expiries={data.resetCreditExpiries ?? []}
        pluginId={data.pluginId}
        compact={compact}
        onClaimed={() => {
          if (data.pluginId) onRefreshPlugin?.(data.pluginId)
        }}
      />
    )
  } else if (showBreakdown && data.modelBreakdown) {
    const breakdown = data.modelBreakdown
    const priced = breakdown.filter((row) => row.costUsd != null && row.costUsd > 0)
    valueNode = (
      <Tooltip>
        <TooltipTrigger
          render={(props) => (
            <span
              {...props}
              className={cn(
                "font-medium tabular-nums shrink-0 underline decoration-dotted underline-offset-2 cursor-default",
                props.className,
              )}
            >
              {data.textValue}
            </span>
          )}
        />
        <TooltipContent side="left" className="max-w-xs p-2">
          <p className="text-[10px] font-medium text-muted-foreground mb-1.5">By model</p>
          <ul className="space-y-1">
            {breakdown.map((row) => (
              <li key={row.model} className="flex justify-between gap-3 text-xs">
                <span className="truncate" title={row.model}>
                  {row.model}
                </span>
                <span className="shrink-0 tabular-nums">
                  {row.percent}%
                  {row.costUsd != null && row.costUsd > 0
                    ? ` · ${formatMoney(row.costUsd, { sourceCurrency: "USD" })}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
          {priced.length < breakdown.length ? (
            <p className="text-[10px] text-muted-foreground mt-1.5">
              Totals exclude unpriced models.
            </p>
          ) : null}
        </TooltipContent>
      </Tooltip>
    )
  }

  if (!data.statusDot || isResets) return valueNode

  const dot = (
    <span
      className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", EXPIRY_DOT[data.statusDot])}
      aria-hidden
    />
  )

  if (data.expiryTooltip) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={(props) => (
            <span {...props} className={cn("flex items-center gap-1", props.className)}>
              {dot}
              {valueNode}
            </span>
          )}
        />
        <TooltipContent side="left" className="max-w-xs whitespace-pre-line text-xs">
          {data.expiryTooltip}
        </TooltipContent>
      </Tooltip>
    )
  }

  return (
    <span className="flex items-center gap-1">
      {dot}
      {valueNode}
    </span>
  )
}

export function WidgetRow({ data, compact, className, onRefreshPlugin }: WidgetRowProps) {
  const isDark = useDarkMode()

  if (data.kind === "barChart" && data.barChartPoints?.length) {
    return (
      <div className={cn(compact ? "py-1" : "py-1.5", className)}>
        <UsageSparkline
          label={data.label}
          points={data.barChartPoints}
          note={data.barChartNote}
        />
      </div>
    )
  }

  if (!data.bounded) {
    return (
      <div
        className={cn(
          "flex items-baseline justify-between gap-2",
          compact ? "py-0.5 text-xs" : "py-1.5 text-sm",
          className,
        )}
      >
        <span className="text-muted-foreground truncate">{data.label}</span>
        <TextValue data={data} compact={compact} onRefreshPlugin={onRefreshPlugin} />
      </div>
    )
  }

  const usedFraction = meterFraction(data)
  const barFraction = displayMeterFraction(data)
  const percent = Math.round(barFraction * 100)
  const hasPaceColor =
    data.isLimitReached ||
    data.paceStatus !== null ||
    data.periodDurationMs !== null ||
    data.used === 0
  const fillClass = data.isLimitReached
    ? PACE_FILL.behind
    : data.paceStatus
      ? PACE_FILL[data.paceStatus]
      : data.periodDurationMs !== null || data.used === 0
        ? usedFraction <= 0.8
          ? PACE_FILL.ahead
          : PACE_FILL["on-track"]
        : "bg-primary"
  const fillColor = hasPaceColor ? undefined : resolveReadableColor(data.color, isDark)
  const clampedMarker =
    typeof data.paceMarkerPercent === "number" && Number.isFinite(data.paceMarkerPercent)
      ? Math.min(100, Math.max(0, data.paceMarkerPercent))
      : null
  const showMarker =
    !data.isLimitReached &&
    clampedMarker !== null &&
    clampedMarker > 0 &&
    clampedMarker < 100

  const hasBurningFastSummary =
    !data.isLimitReached && Boolean(data.isBurningFast && data.burningFastSummary)
  const showSubRow = compact
    ? hasBurningFastSummary
    : hasBurningFastSummary || Boolean(data.textSecondary)

  const progressTrack = (
    <div className="relative">
      <div
        data-slot="progress-track"
        className={cn(
          "relative rounded-full overflow-hidden",
          data.isLimitReached
            ? "bg-status-danger/[0.06] dark:bg-status-danger/[0.08] ring-1 ring-inset ring-status-danger/45 dark:ring-status-danger/55"
            : "bg-muted dark:bg-white/[0.08]",
          compact ? "h-1.5" : "h-2",
        )}
      >
        <div
          data-slot="progress-fill"
          className={cn("h-full rounded-full", !fillColor && fillClass)}
          style={{
            width: `${percent}%`,
            ...(fillColor ? { backgroundColor: fillColor } : {}),
          }}
        />
      </div>
      {showMarker ? (
        <div
          data-slot="progress-marker"
          aria-hidden="true"
          className="absolute -top-0.5 -bottom-0.5 w-[2px] rounded-full z-10 pointer-events-none bg-foreground/90 ring-1 ring-background/70 dark:bg-white dark:ring-black/65"
          style={{
            left: `${clampedMarker}%`,
            transform: "translateX(-50%)",
          }}
        />
      ) : null}
    </div>
  )

  const paceTooltip = data.paceTooltip ?? null

  return (
    <div
      data-limit-reached={data.isLimitReached ? "true" : undefined}
      className={cn(compact ? "py-1" : "py-2", className)}
    >
      <div className={cn("flex items-center gap-2", compact ? "mb-1 text-xs" : "mb-1.5 text-sm")}>
        <span className="font-medium text-foreground truncate flex-1">{data.label}</span>
        {data.isLimitReached ? (
          <span className="inline-flex items-center px-1.5 py-[2px] leading-none text-[10px] font-semibold rounded-full ring-1 ring-inset bg-status-danger/[0.12] dark:bg-status-danger/[0.16] text-status-danger-text ring-status-danger/30 dark:ring-status-danger/35 shrink-0">
            Limit reached
          </span>
        ) : data.isBurningFast ? (
          <span className="inline-flex items-center px-1.5 py-[2px] leading-none text-[10px] font-medium rounded-full ring-1 ring-inset bg-status-danger/[0.10] dark:bg-status-danger/[0.13] text-status-danger-text ring-status-danger/25 shrink-0">
            Burning fast
          </span>
        ) : data.isUseItOrLoseIt ? (
          <span className="inline-flex items-center px-1.5 py-[2px] leading-none text-[10px] font-medium rounded-full ring-1 ring-inset bg-status-info/[0.10] dark:bg-status-info/[0.14] text-status-info-text ring-status-info/25 shrink-0">
            Use it or lose it
          </span>
        ) : null}
        {compact && data.textSecondary ? (
          <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
            {data.textSecondary}
          </span>
        ) : null}
        <span
          className={cn(
            "font-semibold tabular-nums shrink-0",
            data.isLimitReached ? "text-status-danger-text" : "text-foreground",
          )}
        >
          {data.textValue ? <MotionNumber value={data.textValue} className="motion-number" /> : null}
        </span>
      </div>
      {paceTooltip ? (
        <Tooltip>
          <TooltipTrigger
            render={(props) => (
              <div {...props} className={cn("py-1 -my-1 cursor-default", props.className)}>
                {progressTrack}
              </div>
            )}
          />
          <TooltipContent side="top" className="max-w-xs p-2.5 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-popover-foreground">
                {paceTooltip.tone ? (
                  <span
                    className={cn(
                      "inline-block h-1.5 w-1.5 shrink-0 rounded-full",
                      PACE_FILL[paceTooltip.tone],
                    )}
                    aria-hidden
                  />
                ) : null}
                <span>{paceTooltip.headline}</span>
              </div>
              <p className="text-[11px] text-muted-foreground tabular-nums">
                {paceTooltip.markerLine}
              </p>
              {paceTooltip.deltaLine || paceTooltip.projectionLine ? (
                <p className="text-[11px] text-popover-foreground/90 tabular-nums">
                  {[paceTooltip.deltaLine, paceTooltip.projectionLine]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
              {paceTooltip.rateLine ? (
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {paceTooltip.rateLine}
                </p>
              ) : null}
            </div>
          </TooltipContent>
        </Tooltip>
      ) : (
        progressTrack
      )}
      {showSubRow ? (
        <div
          className={cn(
            "flex items-baseline justify-between gap-3 mt-1",
            compact ? "text-[11px]" : "text-xs",
          )}
        >
          <span
            className={cn(
              "min-w-0 truncate tabular-nums",
              hasBurningFastSummary
                ? "font-medium text-status-danger-text"
                : "text-muted-foreground",
            )}
            title={data.paceComparisonText ?? data.burningFastSummary ?? undefined}
          >
            {hasBurningFastSummary ? data.burningFastSummary : ""}
          </span>
          {!compact && data.textSecondary ? (
            <span className="text-muted-foreground tabular-nums shrink-0 text-right">
              {data.textSecondary}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
