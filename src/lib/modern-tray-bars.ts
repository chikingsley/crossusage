import { buildMenuBarContent } from "@/lib/menu-bar-content"
import type { PluginMeta, PluginOutput } from "@/lib/plugin-types"
import type { DisplayMode, PluginSettings } from "@/lib/settings"
import { getTrayPrimaryBars, type TrayPrimaryBar } from "@/lib/tray-primary-progress"

type PluginState = {
  data: PluginOutput | null
  loading: boolean
  error: string | null
}

/** Pinned metrics first; fall back to default tray lines when pins are empty or still loading. */
export function resolveTrayBarsForLayout(args: {
  pinnedMetricIds: string[]
  pluginsMeta: PluginMeta[]
  pluginSettings: PluginSettings
  pluginStates: Record<string, PluginState | undefined>
  displayMode: DisplayMode
  preferWeeklyLimit: boolean
  maxBars?: number
  pluginId?: string
}): TrayPrimaryBar[] {
  const {
    pinnedMetricIds,
    pluginsMeta,
    pluginSettings,
    pluginStates,
    displayMode,
    preferWeeklyLimit,
    maxBars = 4,
    pluginId,
  } = args

  const pinBars = buildMenuBarContent({
    pinnedMetricIds,
    pluginsMeta,
    pluginSettings,
    pluginStates,
    displayMode,
  })
  const scoped = pluginId ? pinBars.filter((bar) => bar.id === pluginId) : pinBars
  if (scoped.length > 0) return scoped.slice(0, maxBars)

  return getTrayPrimaryBars({
    pluginsMeta,
    pluginSettings,
    pluginStates,
    maxBars,
    displayMode,
    pluginId,
    preferWeeklyLimit,
  })
}
