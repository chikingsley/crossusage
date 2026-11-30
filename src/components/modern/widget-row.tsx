import type { ReactNode } from "react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { RateLimitResetsValue } from "@/components/rate-limit-resets-popover"
import { UsageSparkline } from "@/components/usage-sparkline"
import type { WidgetData } from "@/lib/widget-data"
import { meterFraction } from "@/lib/widget-data"
import type { PaceStatus } from "@/lib/pace-status"
import { getPaceStatusText } from "@/lib/pace-tooltip"
import { useDarkMode } from "@/hooks/use-dark-mode"
import { getRelativeLuminance } from "@/lib/color"
import { formatMoney } from "@/lib/locale-format"
import { cn } from "@/lib/utils"
import { MotionNumber } from "@/components/motion-number"

const PACE_DOT: Record<PaceStatus, string> = {
  ahead: "bg-green-500",
  "on-track": "bg-yellow-500",
  behind: "bg-red-500",
}

const PACE_FILL: Record<PaceStatus, string> = {
  ahead: "bg-green-500",
  "on-track": "bg-yellow-500",
  behind: "bg-red-500",
}

const EXPIRY_DOT: Record<string, string> = {
  normal: "bg-blue-500",
  warning: "bg-yellow-500",
  critical: "bg-red-500",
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

function PaceDot({ data, isDark }: { data: WidgetData; isDark: boolean }) {
  if (!data.bounded || !data.paceStatus) return null
  const status = data.paceStatus
  const dotColor = resolveReadableColor(data.color, isDark)
  return (
    <Tooltip>
      <TooltipTrigger
        render={(props) => (
          <span
            {...props}
            className={cn("inline-block w-2 h-2 rounded-full shrink-0", !dotColor && PACE_DOT[status])}
            style={dotColor ? { backgroundColor: dotColor } : undefined}
            aria-label={data.isLimitReached ? "Limit reached" : getPaceStatusText(status)}
          />
        )}
      />
      <TooltipContent side="top" className="text-xs text-center max-w-[200px]">
        {data.isLimitReached ? "Limit reached" : getPaceStatusText(status)}
        {data.paceDetail ? (
          <div className="text-[10px] opacity-70 mt-0.5">{data.paceDetail}</div>
        ) : null}
      </TooltipContent>
    </Tooltip>
  )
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
          compact ? "py-1 text-xs" : "py-1.5 text-sm",
          className,
        )}
      >
        <span className="text-muted-foreground truncate">{data.label}</span>
        <TextValue data={data} compact={compact} onRefreshPlugin={onRefreshPlugin} />
      </div>
    )
  }

  const fraction = meterFraction(data)
  const percent = Math.round(fraction * 100)
  const fillClass =
    data.paceStatus && !data.isLimitReached
      ? PACE_FILL[data.paceStatus]
      : "bg-primary"
  const fillColor = resolveReadableColor(data.color, isDark)
  const clampedMarker =
    typeof data.paceMarkerPercent === "number" && Number.isFinite(data.paceMarkerPercent)
      ? Math.min(100, Math.max(0, data.paceMarkerPercent))
      : null
  const showMarker = clampedMarker !== null && percent > 0 && percent < 100
  const markerTransform =
    clampedMarker === null
      ? undefined
      : clampedMarker <= 0
        ? "translateX(0)"
        : clampedMarker >= 100
          ? "translateX(-100%)"
          : "translateX(-50%)"

  return (
    <div className={cn(compact ? "py-1.5" : "py-2", className)}>
      <div className={cn("flex items-center gap-2 mb-1.5", compact ? "text-xs" : "text-sm")}>
        <PaceDot data={data} isDark={isDark} />
        <span className="font-medium text-foreground truncate flex-1">{data.label}</span>
        {data.isBurningFast && !data.isLimitReached ? (
          <span className="text-[10px] font-medium px-1.5 py-0.2 rounded-full bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30 shrink-0">
            Burning fast
          </span>
        ) : data.isUseItOrLoseIt ? (
          <span className="text-[10px] font-medium px-1.5 py-0.2 rounded-full bg-blue-500/12 text-blue-600 dark:text-blue-300 border border-blue-500/30 shrink-0">
            Use it or lose it
          </span>
        ) : null}
        <span className="font-semibold text-foreground tabular-nums shrink-0">
          {data.textValue ? <MotionNumber value={data.textValue} className="motion-number" /> : null}
        </span>
      </div>
      <div className={cn("relative rounded-full bg-muted dark:bg-white/[0.10] overflow-hidden", compact ? "h-1.5" : "h-2")}>
        <div
          className={cn("h-full rounded-full", !fillColor && fillClass)}
          style={{
            width: `${percent}%`,
            ...(fillColor ? { backgroundColor: fillColor } : {}),
          }}
        />
        {showMarker ? (
          <div
            data-slot="progress-marker"
            aria-hidden="true"
            className="absolute top-0 bottom-0 w-0.5 z-10 pointer-events-none bg-foreground/75 dark:bg-white/80"
            style={{
              left: `${clampedMarker}%`,
              transform: markerTransform,
            }}
          />
        ) : null}
      </div>
      {(data.isBurningFast && data.burningFastSummary) || data.textSecondary ? (
        <div
          className={cn(
            "flex items-baseline justify-between gap-3 mt-1",
            compact ? "text-[11px]" : "text-xs",
          )}
        >
          <span
            className={cn(
              "min-w-0 truncate tabular-nums",
              data.isBurningFast && data.burningFastSummary
                ? "font-medium text-red-600 dark:text-red-400"
                : "text-muted-foreground",
            )}
            title={data.paceComparisonText ?? data.burningFastSummary ?? undefined}
          >
            {data.isBurningFast && data.burningFastSummary ? data.burningFastSummary : ""}
          </span>
          {data.textSecondary ? (
            <span className="text-muted-foreground tabular-nums shrink-0 text-right">
              {data.textSecondary}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
