import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { invoke, isTauri } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"
import { LogicalSize, currentMonitor, getCurrentWindow } from "@tauri-apps/api/window"
import { ChevronLeft, X } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useShallow } from "zustand/react/shallow"
import { LiquidGlassFilter } from "@/components/liquid-glass-filter"
import { PanelFooter } from "@/components/panel-footer"
import { CustomizeView } from "@/components/modern/customize-view"
import {
  WidgetGroupedList,
  buildProviderWidgetGroups,
} from "@/components/modern/widget-grouped-list"
import { AppContent, type AppContentActionProps } from "@/components/app/app-content"
import type { DisplayPluginState } from "@/hooks/app/use-app-plugin-views"
import type { SettingsPluginState } from "@/hooks/app/use-settings-plugin-list"
import { useAppVersion } from "@/hooks/app/use-app-version"
import { useTrayRestartBridge } from "@/hooks/app/use-tray-restart-bridge"
import { useNowTicker } from "@/hooks/use-now-ticker"
import type { UpdateStatus } from "@/hooks/use-app-update"
import { buildMetricDescriptors, findMetricLine } from "@/lib/metric-registry"
import { parseMetricId } from "@/lib/metric-id"
import {
  pinnedIdsFromTrayLines,
  placedIdsFromPluginSettings,
  providerOrderFromPluginSettings,
  migrateModernPlacedToTrayLines,
} from "@/lib/modern-layout"
import { savePanelPinned, savePluginSettings } from "@/lib/settings"
import { resolveWidgetData } from "@/lib/widget-data"
import { getProviderInstanceMeta } from "@/lib/settings"
import { cn } from "@/lib/utils"
import { useAppPluginStore } from "@/stores/app-plugin-store"
import { useAppPreferencesStore } from "@/stores/app-preferences-store"
import { useAppUiStore } from "@/stores/app-ui-store"
import { useModernLayoutStore } from "@/stores/modern-layout-store"
import { useMotionPointer } from "@/hooks/app/use-motion-pointer"

type ModernScreen = "dashboard" | "settings"

type ModernShellProps = {
  onRefreshAll: () => void
  displayPlugins: DisplayPluginState[]
  settingsPlugins: SettingsPluginState[]
  autoUpdateNextAt: number | null
  updateStatus: UpdateStatus
  onUpdateInstall: () => void
  onUpdateCheck: () => void
  appContentProps: AppContentActionProps
  preferWeeklyLimit: boolean
}

export function ModernShell({
  onRefreshAll,
  displayPlugins,
  settingsPlugins,
  autoUpdateNextAt,
  updateStatus,
  onUpdateInstall,
  onUpdateCheck,
  appContentProps,
  preferWeeklyLimit: _preferWeeklyLimit,
}: ModernShellProps) {
  const { t } = useTranslation()
  const [screen, setScreen] = useState<ModernScreen>("dashboard")
  const appVersion = useAppVersion()
  useTrayRestartBridge(updateStatus, onUpdateInstall)

  const { themeMode, displayMode, resetTimerDisplayMode, timeFormatMode, modernDensity, displayCurrency, exchangeRatesRevision, reduceAnimations } =
    useAppPreferencesStore(
    useShallow((s) => ({
      themeMode: s.themeMode,
      displayMode: s.displayMode,
      resetTimerDisplayMode: s.resetTimerDisplayMode,
      timeFormatMode: s.timeFormatMode,
      modernDensity: s.modernDensity,
      displayCurrency: s.displayCurrency,
      exchangeRatesRevision: s.exchangeRatesRevision,
      reduceAnimations: s.reduceAnimations,
    })),
  )

  const { showAbout, setShowAbout, panelPinned, setPanelPinned } = useAppUiStore(
    useShallow((s) => ({
      showAbout: s.showAbout,
      setShowAbout: s.setShowAbout,
      panelPinned: s.panelPinned,
      setPanelPinned: s.setPanelPinned,
    })),
  )

  const { pluginsMeta, pluginSettings } = useAppPluginStore(
    useShallow((s) => ({
      pluginsMeta: s.pluginsMeta,
      pluginSettings: s.pluginSettings,
    })),
  )

  const layout = useModernLayoutStore(
    useShallow((s) => ({
      metricOrderByProvider: s.metricOrderByProvider,
      pinnedMetricIds: s.pinnedMetricIds,
      hydrated: s.hydrated,
      ensureInitialized: s.ensureInitialized,
      setMetricOrder: s.setMetricOrder,
      setTrayFocusProvider: s.setTrayFocusProvider,
      syncDescriptors: s.syncDescriptors,
      syncPinsFromTrayLines: s.syncPinsFromTrayLines,
    })),
  )

  const compact = modernDensity === "compact"
  const nowMs = useNowTicker()

  const setActiveView = useAppUiStore((s) => s.setActiveView)

  const closeSettings = useCallback(() => {
    setActiveView("home")
    setScreen("dashboard")
  }, [setActiveView])

  const toggleSettings = useCallback(() => {
    setScreen((prev) => {
      const next = prev === "settings" ? "dashboard" : "settings"
      setActiveView(next === "settings" ? "settings" : "home")
      return next
    })
  }, [setActiveView])

  const togglePin = useCallback(() => {
    const next = !panelPinned
    setPanelPinned(next)
    if (isTauri()) {
      void invoke("set_panel_pinned", { pinned: next }).catch(console.error)
    }
    void savePanelPinned(next).catch(console.error)
  }, [panelPinned, setPanelPinned])

  useEffect(() => {
    if (!isTauri()) return
    invoke("init_panel").catch(console.error)
  }, [])

  useEffect(() => {
    if (!isTauri()) return
    let cancelled = false
    void invoke<boolean>("is_panel_pinned")
      .then((pinned) => {
        if (!cancelled) {
          setPanelPinned(Boolean(pinned))
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [setPanelPinned])

  useEffect(() => {
    if (showAbout) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return
      if (screen === "settings") {
        e.preventDefault()
        closeSettings()
        return
      }
      if (isTauri() && !panelPinned) {
        void invoke("hide_panel")
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [showAbout, screen, closeSettings, panelPinned])

  useEffect(() => {
    if (!isTauri()) return
    let cancelled = false
    const unlisteners: (() => void)[] = []

    async function setup() {
      const u1 = await listen<string>("tray:navigate", (event) => {
        const target = event.payload
        setActiveView(target)
        setScreen(target === "settings" ? "settings" : "dashboard")
      })
      if (cancelled) {
        u1()
        return
      }
      unlisteners.push(u1)

      const u2 = await listen("tray:show-about", () => {
        setShowAbout(true)
      })
      if (cancelled) {
        u2()
        return
      }
      unlisteners.push(u2)
    }

    void setup()
    return () => {
      cancelled = true
      for (const fn of unlisteners) fn()
    }
  }, [setActiveView, setShowAbout])

  useEffect(() => {
    if (!pluginSettings || !layout.hydrated) return
    const pluginStates = Object.fromEntries(
      displayPlugins.map((p) => [p.meta.id, { data: p.data }]),
    )
    const descriptors = buildMetricDescriptors(pluginsMeta, pluginSettings, pluginStates)
    const state = useModernLayoutStore.getState()

    let settings = pluginSettings
    if (state.initialized && state.placedMetricIds.length > 0) {
      const migrated = migrateModernPlacedToTrayLines(pluginSettings, state.placedMetricIds)
      if (migrated !== pluginSettings) {
        settings = migrated
        useAppPluginStore.getState().setPluginSettings(migrated)
        void savePluginSettings(migrated).catch((e) => console.error("migrateModernPlacedToTrayLines:", e))
      }
    }

    if (!state.initialized) {
      state.ensureInitialized(
        descriptors,
        settings,
        pinnedIdsFromTrayLines(settings.trayLines),
      )
      return
    }
    state.syncDescriptors(descriptors)
    state.syncPinsFromTrayLines(settings.trayLines, descriptors)
  }, [pluginSettings, pluginsMeta, layout.hydrated, displayPlugins])

  const pluginStatesForDescriptors = useMemo(
    () =>
      Object.fromEntries(displayPlugins.map((p) => [p.meta.id, { data: p.data }])),
    [displayPlugins],
  )

  const descriptors = useMemo(
    () => buildMetricDescriptors(pluginsMeta, pluginSettings, pluginStatesForDescriptors),
    [pluginsMeta, pluginSettings, pluginStatesForDescriptors],
  )

  const placedMetricIds = useMemo(
    () => (pluginSettings ? placedIdsFromPluginSettings(pluginSettings, descriptors) : []),
    [pluginSettings, descriptors],
  )

  const providerOrder = useMemo(
    () => (pluginSettings ? providerOrderFromPluginSettings(pluginSettings, descriptors) : []),
    [pluginSettings, descriptors],
  )

  const widgetDataById = useMemo(() => {
    const map = new Map<string, import("@/lib/widget-data").WidgetData>()
    if (!pluginSettings) return map
    for (const d of descriptors) {
      const state = displayPlugins.find((p) => p.meta.id === d.pluginId)
      const line = findMetricLine(state?.data?.lines, d.lineLabel)
      const data = resolveWidgetData({
        metricId: d.id,
        displayName: d.displayName,
        line,
        displayMode,
        resetTimerDisplayMode,
        timeFormatMode,
        nowMs,
      })
      if (data) {
        data.pluginId = d.pluginId
        map.set(d.id, data)
      }
    }
    return map
  }, [descriptors, displayPlugins, displayMode, resetTimerDisplayMode, timeFormatMode, nowMs, pluginSettings, displayCurrency, exchangeRatesRevision])

  const groups = useMemo(
    () =>
      buildProviderWidgetGroups({
        placedMetricIds,
        providerOrder,
        metricOrderByProvider: layout.metricOrderByProvider,
        widgetDataById,
        getMeta: (id) => getProviderInstanceMeta(id, pluginSettings, pluginsMeta) ?? undefined,
      }),
    [
      placedMetricIds,
      providerOrder,
      layout.metricOrderByProvider,
      widgetDataById,
      pluginSettings,
      pluginsMeta,
    ],
  )

  const panelMotionRef = useMotionPointer(!reduceAnimations)
  const navRef = useRef<HTMLElement>(null)
  const dashboardContentRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)

  const dashboardLayoutSignature = useMemo(
    () =>
      groups
        .map(
          (g) =>
            `${g.pluginId}:${g.metrics.length}:${g.metrics.some((m) => Boolean(m.isBurningFast)) ? 1 : 0}`,
        )
        .join(",") +
      "|" +
      modernDensity,
    [groups, modernDensity],
  )

  useEffect(() => {
    if (!isTauri()) return
    if (screen === "dashboard" && !showAbout && groups.length === 0) return
    let cancelled = false
    const raf = window.requestAnimationFrame(() => {
      void (async () => {
        try {
          const platform = await invoke<string>("get_platform")
          if (cancelled || platform === "macos") return
          const monitor = await currentMonitor()
          const scale = monitor?.scaleFactor || window.devicePixelRatio || 1
          const maxLogical = monitor
            ? Math.floor((monitor.size.height / scale) * 0.82)
            : 760
          let desiredLogical: number
          if (screen === "settings" || showAbout) {
            desiredLogical = Math.min(560, maxLogical)
          } else {
            const navH = navRef.current?.getBoundingClientRect().height ?? 0
            const contentH = dashboardContentRef.current?.scrollHeight ?? 0
            const footerH = footerRef.current?.getBoundingClientRect().height ?? 34
            if (contentH <= 0) return
            const extra = compact ? 14 : 18
            desiredLogical = Math.ceil(navH + contentH + footerH + extra)
          }
          const win = getCurrentWindow()
          const inner = await win.innerSize()
          const currentWidthLogical = Math.max(340, Math.round(inner.width / scale))
          const targetHeightLogical = Math.max(240, Math.min(desiredLogical, maxLogical))
          await win.setSize(new LogicalSize(currentWidthLogical, targetHeightLogical))
        } catch {
          // Ignore resize failures in headless/test environments
        }
      })()
    })
    return () => {
      cancelled = true
      window.cancelAnimationFrame(raf)
    }
  }, [screen, showAbout, groups.length, dashboardLayoutSignature, compact])

  const customizeContent = (
    <CustomizeView
      descriptors={descriptors}
      providerOrder={providerOrder}
      metricOrderByProvider={layout.metricOrderByProvider}
      placedMetricIds={placedMetricIds}
      onTogglePlaced={(metricId, enabled) => {
        const labels = descriptors
          .filter((d) => d.pluginId === parseMetricId(metricId)?.pluginId)
          .map((d) => d.lineLabel)
        appContentProps.onDashboardMetricToggle(metricId, enabled, labels)
      }}
      onSetProviderMetricsEnabled={(pluginId, metricIds, enabled) => {
        const labels = metricIds
          .map((id) => parseMetricId(id)?.lineLabel)
          .filter((l): l is string => Boolean(l))
        appContentProps.onProviderDashboardMetrics(pluginId, labels, enabled)
      }}
      onProviderReorder={appContentProps.onReorder}
      onMetricReorder={layout.setMetricOrder}
      compact={compact}
    />
  )

  return (
    <div
      className="app-popover-shell w-full bg-transparent"
      data-density={modernDensity}
    >
      <LiquidGlassFilter active={themeMode === "glass"} />
      <div
        ref={panelMotionRef}
        className="app-panel-surface relative w-full overflow-hidden select-none flex flex-col min-h-[240px]"
        data-ui-layout="modern"
      >
        {screen === "settings" ? (
          <header
            ref={navRef}
            className={cn(
              "flex items-center justify-between gap-2 border-b border-border bg-card/70 dark:bg-card/60",
              compact ? "px-2 py-1.5" : "px-3 py-2",
            )}
          >
            <button
              type="button"
              onClick={closeSettings}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground rounded-md px-1.5 py-1 hover:bg-muted/60 transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.95] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
              <span>{t("modern.dashboard")}</span>
            </button>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-foreground">{t("modern.settings")}</span>
              {appVersion ? (
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  v{appVersion}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={closeSettings}
              aria-label="Close settings"
              title="Close settings"
              className="inline-flex items-center justify-center h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.95] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </header>
        ) : null}

        <div className={cn("relative flex min-h-0 flex-1 flex-col", compact ? "px-2 pt-2 pb-1.5" : "px-2.5 pt-2.5 pb-2")}>
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto scrollbar-none",
              compact ? "text-xs" : "text-base",
            )}
          >
            {screen === "dashboard" ? (
              <div
                ref={dashboardContentRef}
                key="dashboard"
                className={cn("motion-view", compact ? "space-y-1.5 pb-1.5" : "space-y-2.5 pb-2")}
              >
                <WidgetGroupedList
                  groups={groups}
                  compact={compact}
                  onRefreshPlugin={(pluginId) => {
                    appContentProps.onRetryPlugin(pluginId)
                  }}
                  onFocusProvider={layout.setTrayFocusProvider}
                />
              </div>
            ) : (
              <div key="settings" className="motion-view">
                <AppContent
                  {...appContentProps}
                  settingsPlugins={settingsPlugins}
                  customizeContent={customizeContent}
                />
              </div>
            )}
          </div>

          <div ref={footerRef} className="shrink-0">
            <PanelFooter
              version={appVersion}
              autoUpdateNextAt={autoUpdateNextAt}
              updateStatus={updateStatus}
              onUpdateInstall={onUpdateInstall}
              onUpdateCheck={onUpdateCheck}
              onRefreshAll={onRefreshAll}
              settingsOpen={screen === "settings"}
              onToggleSettings={toggleSettings}
              showDivider={screen === "settings"}
              panelPinned={panelPinned}
              onTogglePin={togglePin}
              showAbout={showAbout}
              onShowAbout={() => setShowAbout(true)}
              onCloseAbout={() => setShowAbout(false)}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
