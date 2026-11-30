import { Flame } from "lucide-react"
import type { PluginMeta } from "@/lib/plugin-types"
import { metricIdPrefix, parseMetricId } from "@/lib/metric-id"
import { ProviderIcon } from "@/components/provider-icon"
import { WidgetRow } from "@/components/modern/widget-row"
import { useDarkMode } from "@/hooks/use-dark-mode"
import type { WidgetData } from "@/lib/widget-data"
import { placeholderWidgetData } from "@/lib/widget-data"
import { descriptorLabel } from "@/lib/metric-registry"
import { cn } from "@/lib/utils"

export type ProviderWidgetGroup = {
  pluginId: string
  name: string
  instanceLabel?: string
  iconUrl?: string
  brandColor?: string
  metrics: WidgetData[]
}

type WidgetGroupedListProps = {
  groups: ProviderWidgetGroup[]
  compact?: boolean
  className?: string
  onRefreshPlugin?: (pluginId: string) => void
  onFocusProvider?: (pluginId: string) => void
}

export function collectBurningFastMetrics(groups: ProviderWidgetGroup[]): Array<{
  group: ProviderWidgetGroup
  metric: WidgetData
}> {
  const seen = new Set<string>()
  const items: Array<{ group: ProviderWidgetGroup; metric: WidgetData }> = []
  for (const group of groups) {
    for (const metric of group.metrics) {
      if (!metric.bounded || !metric.isBurningFast || metric.isLimitReached) continue
      if (seen.has(metric.metricId)) continue
      seen.add(metric.metricId)
      items.push({ group, metric })
    }
  }
  items.sort((a, b) => {
    const at = a.metric.projectedExhaustAtMs ?? Number.POSITIVE_INFINITY
    const bt = b.metric.projectedExhaustAtMs ?? Number.POSITIVE_INFINITY
    return at - bt
  })
  return items
}

export function WidgetGroupedList({ groups, compact, className, onRefreshPlugin, onFocusProvider }: WidgetGroupedListProps) {
  if (groups.length === 0) {
    return (
      <div className="text-center text-muted-foreground py-8 text-sm">
        No metrics on dashboard — open Customize to add some.
      </div>
    )
  }

  const burningFast = collectBurningFastMetrics(groups)

  return (
    <div className={cn(compact ? "space-y-1.5" : "space-y-2.5", className)}>
      {burningFast.length > 0 ? (
        <section
          aria-label="Burning Fast"
          className={cn(
            "border border-red-500/40 bg-red-500/[0.06] dark:bg-red-500/[0.10] overflow-hidden motion-card shadow-xs dark:shadow-none",
            compact ? "rounded-lg" : "rounded-xl",
          )}
        >
          <header
            className={cn(
              "flex items-center border-b border-red-500/25 bg-red-500/[0.09] dark:bg-red-500/[0.14]",
              compact ? "gap-1.5 px-2.5 py-1" : "gap-2 px-3.5 py-2.5",
            )}
          >
            <Flame
              className={cn("shrink-0 text-red-500 dark:text-red-400", compact ? "h-3.5 w-3.5" : "h-4 w-4")}
              aria-hidden
            />
            <h3 className={cn("font-semibold truncate flex-1 text-foreground", compact ? "text-xs" : "text-base")}>
              Burning Fast
            </h3>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-300 tabular-nums shrink-0">
              {burningFast.length}
            </span>
          </header>
          <div className={cn("divide-y divide-red-500/15", compact ? "px-2.5 py-0.5" : "px-3.5 py-1.5")}>
            {burningFast.map(({ group, metric }) => {
              const providerLabel = group.instanceLabel
                ? `${group.name} (${group.instanceLabel})`
                : group.name
              return (
                <button
                  key={`burning-${metric.metricId}`}
                  type="button"
                  onClick={onFocusProvider ? () => onFocusProvider(group.pluginId) : undefined}
                  title={metric.paceComparisonText ?? metric.burningFastSummary ?? undefined}
                  className={cn(
                    "w-full flex items-baseline justify-between gap-2 text-left py-1 rounded-sm",
                    compact ? "text-xs" : "text-sm",
                    onFocusProvider ? "cursor-pointer hover:bg-red-500/10" : "",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium text-foreground">
                      {providerLabel} · {metric.label}
                    </span>
                    {metric.burningFastSummary ? (
                      <span className="text-red-600 dark:text-red-300 font-medium">
                        {" · "}
                        {metric.burningFastSummary}
                      </span>
                    ) : null}
                  </span>
                  {metric.textValue ? (
                    <span className="tabular-nums font-medium shrink-0 text-foreground">
                      {metric.textValue}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
        </section>
      ) : null}
      {groups.map((group, index) => (
        <ProviderCard
          key={group.pluginId}
          group={group}
          compact={compact}
          onRefreshPlugin={onRefreshPlugin}
          onFocusProvider={onFocusProvider}
          index={index}
        />
      ))}
    </div>
  )
}

function ProviderCard({
  group,
  compact,
  onRefreshPlugin,
  onFocusProvider,
  index = 0,
}: {
  group: ProviderWidgetGroup
  compact?: boolean
  onRefreshPlugin?: (pluginId: string) => void
  onFocusProvider?: (pluginId: string) => void
  index?: number
}) {
  const isDark = useDarkMode()
  const bounded = group.metrics.filter((m) => m.bounded && m.kind === "progress")
  const charts = group.metrics.filter((m) => m.kind === "barChart")
  const unbounded = group.metrics.filter((m) => !m.bounded && m.kind !== "barChart")

  return (
    <section
      className={cn(
        "border border-border bg-card overflow-hidden motion-card shadow-xs dark:shadow-none",
        compact ? "rounded-lg" : "rounded-xl",
      )}
      style={{
        ["--i" as string]: index,
      }}
    >
      <header
        className={cn(
          "flex items-center border-b border-border/80 bg-muted/40 dark:bg-white/[0.03]",
          compact ? "gap-2 px-2.5 py-1" : "gap-2.5 px-3.5 py-2.5",
          onFocusProvider ? "cursor-pointer hover:bg-muted/60 dark:hover:bg-white/[0.06] transition-colors" : "",
        )}
        onClick={onFocusProvider ? () => onFocusProvider(group.pluginId) : undefined}
      >
        <ProviderIcon
          iconUrl={group.iconUrl}
          brandColor={group.brandColor}
          isDark={isDark}
          sizePx={compact ? 14 : 16}
          className="rounded-xs"
        />
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <h3 className={cn("font-semibold tracking-tight text-foreground truncate", compact ? "text-xs" : "text-base")}>
            {group.name}
          </h3>
          {group.instanceLabel ? (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border shrink-0 truncate max-w-[180px]">
              {group.instanceLabel}
            </span>
          ) : null}
        </div>
      </header>
      <div className={cn(compact ? "px-2.5 py-0.5" : "px-3.5 py-1.5")}>
        <div className="divide-y divide-border/60">
          {bounded.map((m) => (
            <WidgetRow key={m.metricId} data={m} compact={compact} onRefreshPlugin={onRefreshPlugin} />
          ))}
        </div>
        {charts.map((m) => (
          <WidgetRow key={m.metricId} data={m} compact={compact} onRefreshPlugin={onRefreshPlugin} />
        ))}
        {unbounded.length > 0 ? (
          <div
            className={cn(
              bounded.length > 0 || charts.length > 0
                ? "mt-1.5 pt-1.5 border-t border-border/50"
                : "",
              "space-y-0",
            )}
          >
            {unbounded.map((m) => (
              <WidgetRow
                key={m.metricId}
                data={m}
                compact={compact}
                onRefreshPlugin={onRefreshPlugin}
              />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  )
}

export function buildProviderWidgetGroups(args: {
  placedMetricIds: string[]
  providerOrder: string[]
  metricOrderByProvider: Record<string, string[]>
  widgetDataById: Map<string, WidgetData>
  getMeta: (pluginId: string) => PluginMeta | undefined
}): ProviderWidgetGroup[] {
  const {
    placedMetricIds,
    providerOrder,
    metricOrderByProvider,
    widgetDataById,
    getMeta,
  } = args

  const placedSet = new Set(placedMetricIds)
  const providersWithMetrics = new Set<string>()
  for (const id of placedMetricIds) {
    const pluginId = parseMetricId(id)?.pluginId
    if (pluginId) providersWithMetrics.add(pluginId)
  }

  const order =
    providerOrder.length > 0
      ? providerOrder.filter((p) => providersWithMetrics.has(p))
      : Array.from(providersWithMetrics)

  for (const p of providersWithMetrics) {
    if (!order.includes(p)) order.push(p)
  }

  return order
    .map((pluginId): ProviderWidgetGroup | null => {
      const meta = getMeta(pluginId)
      if (!meta) return null
      const orderIds =
        metricOrderByProvider[pluginId] ??
        placedMetricIds.filter((id) => id.startsWith(metricIdPrefix(pluginId)))
      const hasAnyLiveMetric = orderIds.some(
        (id) => placedSet.has(id) && widgetDataById.has(id),
      )
      const metrics: WidgetData[] = []
      for (const id of orderIds) {
        if (!placedSet.has(id)) continue
        const resolved = widgetDataById.get(id)
        if (!resolved && hasAnyLiveMetric) continue
        const data =
          resolved ??
          placeholderWidgetData({
            metricId: id,
            label: descriptorLabel(id),
            displayName: meta.name,
          })
        metrics.push(data)
      }
      if (metrics.length === 0) return null
      let name = meta.name
      if (meta.instanceLabel && name.endsWith(` (${meta.instanceLabel})`)) {
        name = name.slice(0, -(meta.instanceLabel.length + 3))
      }
      return {
        pluginId,
        name,
        instanceLabel: meta.instanceLabel,
        iconUrl: meta.iconUrl,
        brandColor: meta.brandColor,
        metrics,
      }
    })
    .filter((g): g is ProviderWidgetGroup => g !== null)
}
