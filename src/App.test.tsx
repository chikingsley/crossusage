import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest"

const state = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  isTauriMock: vi.fn(() => false),
  setSizeMock: vi.fn(),
  currentMonitorMock: vi.fn(),
  startBatchMock: vi.fn(),
  savePluginSettingsMock: vi.fn(),
  loadPluginSettingsMock: vi.fn(),
  loadAutoUpdateIntervalMock: vi.fn(),
  saveAutoUpdateIntervalMock: vi.fn(),
  loadThemeModeMock: vi.fn(),
  saveThemeModeMock: vi.fn(),
  loadDisplayModeMock: vi.fn(),
  saveDisplayModeMock: vi.fn(),
  loadUIScaleMock: vi.fn(() => "normal"),
  saveUIScaleMock: vi.fn(),
  loadShowTrayIconMock: vi.fn(() => true),
  saveShowTrayIconMock: vi.fn(),
  loadResetTimerDisplayModeMock: vi.fn(),
  saveResetTimerDisplayModeMock: vi.fn(),
  loadMenubarIconStyleMock: vi.fn(),
  saveMenubarIconStyleMock: vi.fn(),
  loadPreferMenubarWeeklyLimitMock: vi.fn(),
  savePreferMenubarWeeklyLimitMock: vi.fn(),
  migrateLegacyTraySettingsMock: vi.fn(),
  loadGlobalShortcutMock: vi.fn(),
  saveGlobalShortcutMock: vi.fn(),
  loadStartHiddenMock: vi.fn(),
  saveStartHiddenMock: vi.fn(),
  loadPanelPinnedMock: vi.fn(),
  savePanelPinnedMock: vi.fn(),
  loadStartOnLoginMock: vi.fn(),
  saveStartOnLoginMock: vi.fn(),
  loadShowAccountIdentityMock: vi.fn(),
  saveShowAccountIdentityMock: vi.fn(),
  autostartEnableMock: vi.fn(),
  autostartDisableMock: vi.fn(),
  autostartIsEnabledMock: vi.fn(),
  renderTrayBarsIconMock: vi.fn(),
  probeHandlers: null as null | {
    onResult: (output: any) => void
    onBatchComplete: (pluginIds: string[]) => void
  },
  trayGetByIdMock: vi.fn(),
  traySetIconMock: vi.fn(),
  traySetIconAsTemplateMock: vi.fn(),
  traySetTitleMock: vi.fn(),
  traySetTooltipMock: vi.fn(),
  resolveResourceMock: vi.fn(),
}))

const dndState = vi.hoisted(() => ({
  latestOnDragEnd: null as null | ((event: any) => void),
}))

const updaterState = vi.hoisted(() => ({
  checkMock: vi.fn(async () => null),
  relaunchMock: vi.fn(async () => undefined),
}))

const eventState = vi.hoisted(() => {
  const handlers = new Map<string, (event: any) => void>()
  return {
    handlers,
    listenMock: vi.fn(async (eventName: string, handler: (event: any) => void) => {
      handlers.set(eventName, handler)
      return () => { handlers.delete(eventName) }
    }),
  }
})

const menuState = vi.hoisted(() => ({
  iconMenuItemConfigs: [] as Array<{ id: string; action?: () => void; enabled?: boolean; icon?: unknown }>,
  iconMenuItemNewMock: vi.fn(),
  iconMenuItemCloseMock: vi.fn(async () => undefined),
  predefinedMenuItemNewMock: vi.fn(),
  predefinedMenuItemCloseMock: vi.fn(async () => undefined),
  menuNewMock: vi.fn(),
  menuPopupMock: vi.fn(async () => undefined),
  menuCloseMock: vi.fn(async () => undefined),
}))

vi.mock("@dnd-kit/core", () => ({
  DndContext: ({ children, onDragEnd }: { children: ReactNode; onDragEnd?: (event: any) => void }) => {
    dndState.latestOnDragEnd = onDragEnd ?? null
    return <div>{children}</div>
  },
  closestCenter: vi.fn(),
  PointerSensor: class { },
  KeyboardSensor: class { },
  useSensor: vi.fn((_sensor: any, options?: any) => ({ sensor: _sensor, options })),
  useSensors: vi.fn((...sensors: any[]) => sensors),
}))

vi.mock("@dnd-kit/sortable", () => ({
  arrayMove: (items: any[], from: number, to: number) => {
    const next = [...items]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    return next
  },
  SortableContext: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  sortableKeyboardCoordinates: vi.fn(),
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: vi.fn(),
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
  verticalListSortingStrategy: vi.fn(),
}))

vi.mock("@dnd-kit/utilities", () => ({
  CSS: { Transform: { toString: () => "" } },
}))

vi.mock("@tauri-apps/api/core", () => ({
  invoke: state.invokeMock,
  isTauri: state.isTauriMock,
}))

vi.mock("@tauri-apps/api/event", () => ({
  listen: eventState.listenMock,
}))

vi.mock("@tauri-apps/api/menu", () => ({
  IconMenuItem: {
    new: async (config: { id: string; action?: () => void }) => {
      menuState.iconMenuItemConfigs.push(config)
      menuState.iconMenuItemNewMock(config)
      return {
        ...config,
        close: menuState.iconMenuItemCloseMock,
      }
    },
  },
  MenuItem: {
    new: async (config: { id: string; action?: () => void }) => {
      menuState.iconMenuItemConfigs.push(config)
      menuState.iconMenuItemNewMock(config)
      return {
        ...config,
        close: menuState.iconMenuItemCloseMock,
      }
    },
  },
  PredefinedMenuItem: {
    new: async (config: unknown) => {
      menuState.predefinedMenuItemNewMock(config)
      return {
        ...((typeof config === "object" && config !== null ? config : {}) as Record<string, unknown>),
        close: menuState.predefinedMenuItemCloseMock,
      }
    },
  },
  Menu: {
    new: async (config: unknown) => {
      menuState.menuNewMock(config)
      return {
        popup: menuState.menuPopupMock,
        close: menuState.menuCloseMock,
      }
    },
  },
}))

vi.mock("@tauri-apps/api/tray", () => ({
  TrayIcon: {
    getById: state.trayGetByIdMock,
  },
}))

vi.mock("@tauri-apps/api/path", () => ({
  resolveResource: state.resolveResourceMock,
}))

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ setSize: state.setSizeMock }),
  PhysicalSize: class {
    width: number
    height: number
    constructor(width: number, height: number) {
      this.width = width
      this.height = height
    }
  },
  currentMonitor: state.currentMonitorMock,
}))

vi.mock("@tauri-apps/api/app", () => ({
  getVersion: () => Promise.resolve("0.0.0-test"),
}))

vi.mock("@tauri-apps/plugin-updater", () => ({
  check: updaterState.checkMock,
}))

vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch: updaterState.relaunchMock,
}))

vi.mock("@tauri-apps/plugin-autostart", () => ({
  enable: state.autostartEnableMock,
  disable: state.autostartDisableMock,
  isEnabled: state.autostartIsEnabledMock,
}))

vi.mock("@tauri-apps/plugin-notification", () => ({
  isPermissionGranted: vi.fn().mockResolvedValue(true),
  requestPermission: vi.fn().mockResolvedValue("granted"),
  sendNotification: vi.fn(),
  onAction: vi.fn(async () => ({ unregister: vi.fn(async () => undefined) })),
}))

vi.mock("@/lib/tray-icon-size", () => ({
  getTrayIconSizePx: () => 36,
}))

vi.mock("@/lib/tray-bars-icon", async () => {
  const actual = await vi.importActual<typeof import("@/lib/tray-bars-icon")>("@/lib/tray-bars-icon")
  return {
    ...actual,
    renderTrayBarsIcon: state.renderTrayBarsIconMock,
  }
})

vi.mock("@/hooks/use-probe-events", () => ({
  useProbeEvents: (handlers: {
    onResult: (output: any) => void
    onBatchComplete: (pluginIds: string[]) => void
  }) => {
    state.probeHandlers = handlers
    return { startBatch: state.startBatchMock }
  },
}))

vi.mock("@/lib/settings", async () => {
  const actual = await vi.importActual<typeof import("@/lib/settings")>("@/lib/settings")
  return {
    ...actual,
    loadShowTrayIcon: state.loadShowTrayIconMock,
    saveShowTrayIcon: state.saveShowTrayIconMock,
    loadUIScale: state.loadUIScaleMock,
    saveUIScale: state.saveUIScaleMock,
    loadPluginSettings: state.loadPluginSettingsMock,
    savePluginSettings: state.savePluginSettingsMock,
    loadAutoUpdateInterval: state.loadAutoUpdateIntervalMock,
    saveAutoUpdateInterval: state.saveAutoUpdateIntervalMock,
    loadThemeMode: state.loadThemeModeMock,
    saveThemeMode: state.saveThemeModeMock,
    loadModernDensity: async () => "regular" as const,
    loadModernLayout: async () => ({
      placedMetricIds: [],
      providerOrder: [],
      metricOrderByProvider: {},
      pinnedMetricIds: [],
      trayFocusProviderId: null,
      initialized: false,
    }),
    saveModernLayout: async () => undefined,
    loadPersistUsageHistory: async () => false,
    loadUsageHistoryRetentionDays: async () => 90,
    loadReduceAnimations: async () => false,
    loadTimeFormatMode: async () => "auto" as const,
    loadAppLocale: async () => "auto" as const,
    loadDisplayCurrency: async () => "auto" as const,
    loadShowTrayInsight: async () => true,
    loadUsageAlertEnabled: async () => false,
    loadUsageAlertThreshold: async () => 20 as const,
    loadUsageAlertCustomThreshold: async () => null,
    loadUsageAlertSound: async () => "Basso" as const,
    loadUsagePaceAlertEnabled: async () => true,
    loadUsageSpikeAlertEnabled: async () => false,
    loadUsageSpikeAlertThresholdPct: async () => 50 as const,
    listNewlyBundledPluginIds: () => [],
    loadNotifiedNewProviders: async () => [],
    saveNotifiedNewProviders: async () => undefined,
    loadDisplayMode: state.loadDisplayModeMock,
    saveDisplayMode: state.saveDisplayModeMock,
    loadResetTimerDisplayMode: state.loadResetTimerDisplayModeMock,
    saveResetTimerDisplayMode: state.saveResetTimerDisplayModeMock,
    loadMenubarIconStyle: state.loadMenubarIconStyleMock,
    saveMenubarIconStyle: state.saveMenubarIconStyleMock,
    loadPreferMenubarWeeklyLimit: state.loadPreferMenubarWeeklyLimitMock,
    savePreferMenubarWeeklyLimit: state.savePreferMenubarWeeklyLimitMock,
    migrateLegacyTraySettings: state.migrateLegacyTraySettingsMock,
    loadGlobalShortcut: state.loadGlobalShortcutMock,
    saveGlobalShortcut: state.saveGlobalShortcutMock,
    loadStartHidden: state.loadStartHiddenMock,
    saveStartHidden: state.saveStartHiddenMock,
    loadPanelPinned: state.loadPanelPinnedMock,
    savePanelPinned: state.savePanelPinnedMock,
    loadStartOnLogin: state.loadStartOnLoginMock,
    saveStartOnLogin: state.saveStartOnLoginMock,
    loadShowAccountIdentity: state.loadShowAccountIdentityMock,
    saveShowAccountIdentity: state.saveShowAccountIdentityMock,
  }
})

import { App } from "@/App"
import { EMPTY_MODERN_LAYOUT } from "@/lib/modern-layout"
import { useAppPluginStore } from "@/stores/app-plugin-store"
import { useAppPreferencesStore } from "@/stores/app-preferences-store"
import { useAppUiStore } from "@/stores/app-ui-store"
import { useModernLayoutStore } from "@/stores/modern-layout-store"

describe("App", () => {
  beforeEach(() => {
    useAppUiStore.getState().resetState()
    useAppPluginStore.getState().resetState()
    useAppPreferencesStore.getState().resetState()
    useModernLayoutStore.setState({ ...EMPTY_MODERN_LAYOUT, hydrated: false, pinLimitNotice: null })

    state.probeHandlers = null
    state.invokeMock.mockReset()
    state.isTauriMock.mockReset()
    state.isTauriMock.mockReturnValue(false)
    state.setSizeMock.mockReset()
    state.currentMonitorMock.mockReset()
    state.startBatchMock.mockReset()
    state.savePluginSettingsMock.mockReset()
    state.loadPluginSettingsMock.mockReset()
    state.loadAutoUpdateIntervalMock.mockReset()
    state.saveAutoUpdateIntervalMock.mockReset()
    state.loadThemeModeMock.mockReset()
    state.saveThemeModeMock.mockReset()
    state.loadDisplayModeMock.mockReset()
    state.saveDisplayModeMock.mockReset()
    state.loadResetTimerDisplayModeMock.mockReset()
    state.saveResetTimerDisplayModeMock.mockReset()
    state.loadMenubarIconStyleMock.mockReset()
    state.saveMenubarIconStyleMock.mockReset()
    state.loadPreferMenubarWeeklyLimitMock.mockReset()
    state.savePreferMenubarWeeklyLimitMock.mockReset()
    state.migrateLegacyTraySettingsMock.mockReset()
    state.loadGlobalShortcutMock.mockReset()
    state.saveGlobalShortcutMock.mockReset()
    state.loadStartHiddenMock.mockReset()
    state.saveStartHiddenMock.mockReset()
    state.loadPanelPinnedMock.mockReset()
    state.savePanelPinnedMock.mockReset()
    state.loadStartOnLoginMock.mockReset()
    state.saveStartOnLoginMock.mockReset()
    state.loadShowAccountIdentityMock.mockReset()
    state.saveShowAccountIdentityMock.mockReset()
    state.autostartEnableMock.mockReset()
    state.autostartDisableMock.mockReset()
    state.autostartIsEnabledMock.mockReset()
    state.renderTrayBarsIconMock.mockReset()
    state.trayGetByIdMock.mockReset()
    state.traySetIconMock.mockReset()
    state.traySetIconAsTemplateMock.mockReset()
    state.traySetTitleMock.mockReset()
    state.traySetTooltipMock.mockReset()
    state.resolveResourceMock.mockReset()
    menuState.iconMenuItemConfigs.length = 0
    menuState.iconMenuItemNewMock.mockReset()
    menuState.iconMenuItemCloseMock.mockReset()
    menuState.predefinedMenuItemNewMock.mockReset()
    menuState.predefinedMenuItemCloseMock.mockReset()
    menuState.menuNewMock.mockReset()
    menuState.menuPopupMock.mockReset()
    menuState.menuCloseMock.mockReset()
    eventState.handlers.clear()
    eventState.listenMock.mockReset()
    updaterState.checkMock.mockReset()
    updaterState.relaunchMock.mockReset()
    updaterState.checkMock.mockResolvedValue(null)
    state.savePluginSettingsMock.mockResolvedValue(undefined)
    state.saveAutoUpdateIntervalMock.mockResolvedValue(undefined)
    state.loadThemeModeMock.mockResolvedValue("system")
    state.saveThemeModeMock.mockResolvedValue(undefined)
    state.loadDisplayModeMock.mockResolvedValue("left")
    state.saveDisplayModeMock.mockResolvedValue(undefined)
    state.loadResetTimerDisplayModeMock.mockResolvedValue("relative")
    state.saveResetTimerDisplayModeMock.mockResolvedValue(undefined)
    state.loadMenubarIconStyleMock.mockResolvedValue("provider")
    state.saveMenubarIconStyleMock.mockResolvedValue(undefined)
    state.loadPreferMenubarWeeklyLimitMock.mockResolvedValue(false)
    state.savePreferMenubarWeeklyLimitMock.mockResolvedValue(undefined)
    state.migrateLegacyTraySettingsMock.mockResolvedValue(undefined)
    state.loadGlobalShortcutMock.mockResolvedValue(null)
    state.saveGlobalShortcutMock.mockResolvedValue(undefined)
    state.loadStartHiddenMock.mockResolvedValue(false)
    state.saveStartHiddenMock.mockResolvedValue(undefined)
    state.loadPanelPinnedMock.mockResolvedValue(false)
    state.savePanelPinnedMock.mockResolvedValue(undefined)
    state.loadStartOnLoginMock.mockResolvedValue(false)
    state.saveStartOnLoginMock.mockResolvedValue(undefined)
    state.loadShowAccountIdentityMock.mockResolvedValue(true)
    state.saveShowAccountIdentityMock.mockResolvedValue(undefined)
    state.autostartEnableMock.mockResolvedValue(undefined)
    state.autostartDisableMock.mockResolvedValue(undefined)
    state.autostartIsEnabledMock.mockResolvedValue(false)
    state.renderTrayBarsIconMock.mockResolvedValue({})
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get() {
        return 100
      },
    })
    state.currentMonitorMock.mockResolvedValue({ size: { height: 1000 } })
    state.startBatchMock.mockResolvedValue(["a"])
    state.trayGetByIdMock.mockResolvedValue({
      setIcon: state.traySetIconMock.mockResolvedValue(undefined),
      setIconAsTemplate: state.traySetIconAsTemplateMock.mockResolvedValue(undefined),
      setTitle: state.traySetTitleMock.mockResolvedValue(undefined),
      setTooltip: state.traySetTooltipMock.mockResolvedValue(undefined),
    })
    state.resolveResourceMock.mockResolvedValue("/resource/icons/tray-icon.png")
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "is_panel_pinned") return false
      if (cmd === "list_provider_accounts") return []
      if (cmd === "get_os_diagnostics") {
        return { family: "macos", arch: "aarch64", distro: null, kernel: null }
      }
      if (cmd === "list_plugins") {
        return [
          { id: "a", name: "Alpha", iconUrl: "icon-a", primaryProgressLabel: null, lines: [{ type: "text", label: "Now", scope: "overview" }] },
          { id: "b", name: "Beta", iconUrl: "icon-b", primaryProgressLabel: null, lines: [] },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValue({ order: ["a"], disabled: [] })
    state.loadAutoUpdateIntervalMock.mockResolvedValue(15)
  })

  afterEach(() => {
    vi.useRealTimers()
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollHeight
  })

  it("applies theme mode changes to document", async () => {
    const mq = {
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList
    const mmSpy = vi.spyOn(window, "matchMedia").mockReturnValue(mq)

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Look" }))

    // Dark
    await userEvent.click(await screen.findByRole("radio", { name: "Dark" }))
    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(document.documentElement.classList.contains("glass")).toBe(false)

    // Light
    await userEvent.click(await screen.findByRole("radio", { name: "Light" }))
    expect(document.documentElement.classList.contains("dark")).toBe(false)
    expect(document.documentElement.classList.contains("glass")).toBe(false)

    // Glass
    await userEvent.click(await screen.findByRole("radio", { name: "Glass" }))
    expect(document.documentElement.classList.contains("dark")).toBe(false)
    expect(document.documentElement.classList.contains("glass")).toBe(true)

    // Back to system should subscribe to matchMedia changes
    await userEvent.click(await screen.findByRole("radio", { name: "System" }))
    expect(mq.addEventListener).toHaveBeenCalled()
    expect(document.documentElement.classList.contains("glass")).toBe(false)

    mmSpy.mockRestore()
  })

  it("syncs native liquid glass mode when running in tauri", async () => {
    state.isTauriMock.mockReturnValue(true)

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Look" }))

    await userEvent.click(await screen.findByRole("radio", { name: "Glass" }))
    await waitFor(() =>
      expect(state.invokeMock).toHaveBeenCalledWith("set_liquid_glass_enabled", { enabled: true })
    )

    await userEvent.click(await screen.findByRole("radio", { name: "Light" }))
    await waitFor(() =>
      expect(state.invokeMock).toHaveBeenCalledWith("set_liquid_glass_enabled", { enabled: false })
    )
  })

  it("loads plugins, normalizes settings, and renders dashboard", async () => {
    state.isTauriMock.mockReturnValue(true)
    render(<App />)
    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("list_plugins"))
    await waitFor(() => expect(state.savePluginSettingsMock).toHaveBeenCalled())
    await waitFor(() => expect(state.migrateLegacyTraySettingsMock).toHaveBeenCalled())
    expect(screen.getByText("Alpha")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Dashboard" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Customize" })).not.toBeInTheDocument()
    const settingsBtn = screen.getByRole("button", { name: "Settings" })
    expect(settingsBtn).toBeInTheDocument()
    await userEvent.click(settingsBtn)
    expect(await screen.findByRole("button", { name: "Customize" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Close settings" })).toBeInTheDocument()
  })

  it("calls migrateLegacyTraySettings before loadMenubarIconStyle during bootstrap", async () => {
    state.isTauriMock.mockReturnValue(true)
    render(<App />)
    await waitFor(() => expect(state.migrateLegacyTraySettingsMock).toHaveBeenCalled())
    await waitFor(() => expect(state.loadMenubarIconStyleMock).toHaveBeenCalled())

    const migrateOrder = state.migrateLegacyTraySettingsMock.mock.invocationCallOrder[0]
    const loadOrder = state.loadMenubarIconStyleMock.mock.invocationCallOrder[0]
    expect(migrateOrder).toBeLessThan(loadOrder)
  })

  it("skips saving settings when already normalized", async () => {
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })
    render(<App />)
    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("list_plugins"))
    expect((await screen.findAllByText("Alpha")).length).toBeGreaterThan(0)
    expect(state.savePluginSettingsMock).not.toHaveBeenCalled()
  })

  it("handles probe results", async () => {
    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    expect(state.probeHandlers).not.toBeNull()
    state.probeHandlers?.onResult({
      providerId: "a",
      displayName: "Alpha",
      iconUrl: "icon-a",
      lines: [{ type: "text", label: "Now", value: "Later" }],
    })
    state.probeHandlers?.onBatchComplete(["a"])
    await screen.findByText("Now")
  })

  it("updates tray icon on probe results when plugin has a primary progress", async () => {
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        return [
          {
            id: "a",
            name: "Alpha",
            iconUrl: "icon-a",
            iconFilePath: "",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a"], disabled: [] })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())

    state.probeHandlers?.onResult({
      providerId: "a",
      displayName: "Alpha",
      iconUrl: "icon-a",
      lines: [{ type: "progress", label: "Session", used: 50, limit: 100, format: { kind: "percent" } }],
    })

    await waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalled())
    await waitFor(() => expect(state.traySetIconMock).toHaveBeenCalled())
  })

  it("renders first provider tray icon on launch before probe data", async () => {
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        return [
          {
            id: "a",
            name: "Alpha",
            iconUrl: "icon-a",
            iconFilePath: "",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
          {
            id: "b",
            name: "Beta",
            iconUrl: "icon-b",
            iconFilePath: "",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())

    await waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalled())
    const firstCall = state.renderTrayBarsIconMock.mock.calls[0]?.[0]
    expect(firstCall.providerIconUrl).toBe("icon-a")
    expect(firstCall.percentText).toBe("--%")
    await waitFor(() => expect(state.traySetTitleMock).toHaveBeenCalledWith(null))
  })

  it("bars style path passed to renderTrayBarsIcon when loadMenubarIconStyle returns bars", async () => {
    state.loadMenubarIconStyleMock.mockResolvedValue("bars")
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        return [
          {
            id: "a",
            name: "Alpha",
            iconUrl: "icon-a",
            iconFilePath: "",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
          {
            id: "b",
            name: "Beta",
            iconUrl: "icon-b",
            iconFilePath: "",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    await waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalled())

    const firstCallArgs = state.renderTrayBarsIconMock.mock.calls[0]
    expect(firstCallArgs).toBeDefined()
    const firstCall = firstCallArgs![0]
    expect(firstCall.style).toBe("bars")
    expect(firstCall.bars.length).toBeGreaterThanOrEqual(2)
  })

  it("donut style path passed to renderTrayBarsIcon and clears tray title", async () => {
    state.loadMenubarIconStyleMock.mockResolvedValue("donut")
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        return [
          {
            id: "a",
            name: "Alpha",
            iconUrl: "icon-a",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
          {
            id: "b",
            name: "Beta",
            iconUrl: "icon-b",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    await waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalled())

    const firstCallArgs = state.renderTrayBarsIconMock.mock.calls[0]
    expect(firstCallArgs).toBeDefined()
    const firstCall = firstCallArgs![0]
    expect(firstCall.style).toBe("donut")
    expect(firstCall.providerIconUrl).toBe("icon-a")
    expect(firstCall.percentText).toBeUndefined()

    await waitFor(() => expect(state.traySetTitleMock).toHaveBeenCalledWith(""))
    expect(state.traySetTitleMock).not.toHaveBeenCalledWith("--%")
  })

  it("logo bar style passes the selected provider logo to renderTrayBarsIcon", async () => {
    state.loadMenubarIconStyleMock.mockResolvedValue("logoBar")
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        return [
          {
            id: "a",
            name: "Alpha",
            iconUrl: "icon-a",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a"], disabled: [] })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    await waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalled())

    const firstCall = state.renderTrayBarsIconMock.mock.calls[0]?.[0]
    expect(firstCall.style).toBe("logoBar")
    expect(firstCall.providerIconUrl).toBe("icon-a")
    await waitFor(() => expect(state.traySetTitleMock).toHaveBeenCalledWith(""))
  })

  it("all logos style passes each provider logo to renderTrayBarsIcon", async () => {
    state.loadMenubarIconStyleMock.mockResolvedValue("logoGrid")
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        return [
          {
            id: "a",
            name: "Alpha",
            iconUrl: "icon-a",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
          {
            id: "b",
            name: "Beta",
            iconUrl: "icon-b",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    await waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalled())

    const firstCall = state.renderTrayBarsIconMock.mock.calls[0]?.[0]
    expect(firstCall.style).toBe("logoGrid")
    expect(firstCall.providerIcons).toEqual([
      { id: "a", iconUrl: "icon-a" },
      { id: "b", iconUrl: "icon-b" },
    ])
    expect(firstCall.bars).toHaveLength(2)
  })

  it("renders percent text in tray icon when native title is unavailable", async () => {
    state.trayGetByIdMock.mockResolvedValueOnce({
      setIcon: state.traySetIconMock.mockResolvedValue(undefined),
      setIconAsTemplate: state.traySetIconAsTemplateMock.mockResolvedValue(undefined),
      setTooltip: state.traySetTooltipMock.mockResolvedValue(undefined),
    })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    await waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalled())

    const firstCall = state.renderTrayBarsIconMock.mock.calls[0]?.[0]
    expect(firstCall.style).toBe("provider")
    expect(firstCall.providerIconUrl).toBe("icon-a")
    expect(firstCall.percentText).toBe("--%")
    expect(state.traySetTitleMock).not.toHaveBeenCalled()
  })

  it("focuses selected provider on header click and keeps it on settings", async () => {
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        return [
          {
            id: "a",
            name: "Alpha",
            iconUrl: "icon-a",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
          {
            id: "b",
            name: "Beta",
            iconUrl: "icon-b",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())

    state.probeHandlers?.onResult({
      providerId: "a",
      displayName: "Alpha",
      iconUrl: "icon-a",
      lines: [{ type: "progress", label: "Session", used: 50, limit: 100, format: { kind: "percent" } }],
    })
    state.probeHandlers?.onResult({
      providerId: "b",
      displayName: "Beta",
      iconUrl: "icon-b",
      lines: [{ type: "progress", label: "Session", used: 30, limit: 100, format: { kind: "percent" } }],
    })

    await waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalled())
    await userEvent.click(screen.getByRole("heading", { name: "Beta" }))

    await waitFor(() => {
      const latestCall = state.renderTrayBarsIconMock.mock.calls.at(-1)?.[0]
      expect(latestCall.providerIconUrl).toBe("icon-b")
    })
    await waitFor(() => expect(state.traySetTitleMock).toHaveBeenCalledWith(null))

    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await waitFor(() => {
      const latestCall = state.renderTrayBarsIconMock.mock.calls.at(-1)?.[0]
      expect(latestCall.providerIconUrl).toBe("icon-b")
    })
    await waitFor(() => expect(state.traySetTitleMock).toHaveBeenCalledWith(null))
  })

  it("opens and closes settings via gear icon, close button, and Escape", async () => {
    render(<App />)

    const settingsBtn = await screen.findByRole("button", { name: "Settings" })
    await userEvent.click(settingsBtn)
    expect(await screen.findByRole("button", { name: "Customize" })).toBeInTheDocument()

    // Close via Escape back to Dashboard
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Close settings" })).not.toBeInTheDocument()
    })

    // Reopen and close via explicit Close button
    await userEvent.click(settingsBtn)
    await userEvent.click(await screen.findByRole("button", { name: "Close settings" }))
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Close settings" })).not.toBeInTheDocument()
    })
  })

  it("updates display mode in settings", async () => {
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])

    await userEvent.click(await screen.findByRole("radio", { name: "Used" }))
    expect(state.saveDisplayModeMock).toHaveBeenCalledWith("used")
  })

  it("settings UI persists menubar icon style change", async () => {
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Tray" }))

    expect(screen.getByRole("heading", { name: "Tray / menu bar icon" })).toBeVisible()
    const barsRadio = await screen.findByRole("radio", { name: "Battery bars" })
    await userEvent.click(barsRadio)
    expect(state.saveMenubarIconStyleMock).toHaveBeenCalledWith("bars")

    await waitFor(() => {
      const latestCall = state.renderTrayBarsIconMock.mock.calls.at(-1)?.[0]
      expect(latestCall).toBeDefined()
      expect(latestCall!.style).toBe("bars")
    })
  })

  it("settings UI persists donut menubar icon style change", async () => {
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Tray" }))

    expect(screen.getByRole("heading", { name: "Tray / menu bar icon" })).toBeVisible()
    const donutRadio = await screen.findByRole("radio", { name: "Pie chart" })
    await userEvent.click(donutRadio)
    expect(state.saveMenubarIconStyleMock).toHaveBeenCalledWith("donut")

    await waitFor(() => {
      const latestCall = state.renderTrayBarsIconMock.mock.calls.at(-1)?.[0]
      expect(latestCall).toBeDefined()
      expect(latestCall!.style).toBe("donut")
    })
  })

  it("logs when saving display mode fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.saveDisplayModeMock.mockRejectedValueOnce(new Error("save display mode"))

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])

    await userEvent.click(await screen.findByRole("radio", { name: "Used" }))
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())

    errorSpy.mockRestore()
  })

  it("does not render legacy bar icon controls in settings", async () => {
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    expect(screen.queryByText("Bar Icon")).not.toBeInTheDocument()
    expect(screen.queryByText("Show percentage")).not.toBeInTheDocument()
  })

  it("navigates to Settings when tray navigates to settings", async () => {
    state.isTauriMock.mockReturnValue(true)
    render(<App />)

    await waitFor(() => expect(eventState.listenMock).toHaveBeenCalled())
    const handler = eventState.handlers.get("tray:navigate")
    expect(handler).toBeTruthy()
    handler?.({ payload: "settings" })

    await screen.findByText("Language & region")
  })

  it("hides the panel on Escape when running in Tauri", async () => {
    state.isTauriMock.mockReturnValue(true)
    render(<App />)

    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("list_plugins"))

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))

    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("hide_panel"))
  })

  it("toggles plugins in settings", async () => {
    // Use already-normalised settings so no init save fires (b is disabled
    // because "b" is not in DEFAULT_ENABLED_PLUGINS = ["claude","codex","cursor"])
    state.loadPluginSettingsMock.mockResolvedValue({ order: ["a", "b"], disabled: ["b"] })
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Providers" }))
    // Re-query before each click: the Checkbox remounts on each toggle because
    // its key includes plugin.enabled, so the reference goes stale after click 1.
    await userEvent.click((await screen.findAllByRole("checkbox")).at(-1)!)
    expect(state.savePluginSettingsMock).toHaveBeenCalledTimes(1)
    await userEvent.click((await screen.findAllByRole("checkbox")).at(-1)!)
    expect(state.savePluginSettingsMock).toHaveBeenCalledTimes(2)
  })

  it("updates auto-update interval in settings", async () => {
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("radio", { name: "30 min" }))
    expect(state.saveAutoUpdateIntervalMock).toHaveBeenCalledWith(30)
  })

  it("logs when saving auto-update interval fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.saveAutoUpdateIntervalMock.mockRejectedValueOnce(new Error("save interval"))
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("radio", { name: "30 min" }))
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())
    errorSpy.mockRestore()
  })

  it("updates start on login in settings", async () => {
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "More" }))
    await userEvent.click(await screen.findByText("Start on login"))
    expect(state.saveStartOnLoginMock).toHaveBeenCalledWith(true)
  })

  it("applies start on login state on startup in tauri", async () => {
    state.isTauriMock.mockReturnValue(true)
    state.loadStartOnLoginMock.mockResolvedValueOnce(true)
    state.autostartIsEnabledMock.mockResolvedValueOnce(false)

    render(<App />)

    await waitFor(() => expect(state.autostartIsEnabledMock).toHaveBeenCalled())
    await waitFor(() => expect(state.autostartEnableMock).toHaveBeenCalled())
    expect(state.autostartDisableMock).not.toHaveBeenCalled()
  })

  it("logs when saving start on login fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.saveStartOnLoginMock.mockRejectedValueOnce(new Error("save start on login failed"))

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "More" }))
    await userEvent.click(await screen.findByText("Start on login"))

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to save start on login:", expect.any(Error))
    )
    errorSpy.mockRestore()
  })

  it("logs when applying start on login setting fails on startup", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.isTauriMock.mockReturnValue(true)
    state.loadStartOnLoginMock.mockResolvedValueOnce(true)
    state.autostartIsEnabledMock.mockRejectedValueOnce(new Error("autostart status failed"))

    render(<App />)

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to apply start on login setting:", expect.any(Error))
    )
    errorSpy.mockRestore()
  })

  it("logs when updating start on login fails from settings", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.isTauriMock.mockReturnValue(true)
    state.loadStartOnLoginMock.mockResolvedValueOnce(false)
    state.autostartIsEnabledMock
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("toggle failed"))

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "More" }))
    await userEvent.click(await screen.findByText("Start on login"))

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to update start on login:", expect.any(Error))
    )
    errorSpy.mockRestore()
  })

  it("logs when loading display mode fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.loadDisplayModeMock.mockRejectedValueOnce(new Error("load display mode"))

    render(<App />)
    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("list_plugins"))
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())

    errorSpy.mockRestore()
  })

  it("logs error when loading menubar icon style fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    state.loadMenubarIconStyleMock.mockRejectedValueOnce(new Error("load menubar icon style failed"))

    render(<App />)
    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("list_plugins"))
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to load menubar icon style:", expect.any(Error))
    )

    errorSpy.mockRestore()
  })

  it("logs when migrating legacy tray settings fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.migrateLegacyTraySettingsMock.mockRejectedValueOnce(new Error("migrate legacy tray"))

    render(<App />)
    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("list_plugins"))
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())

    errorSpy.mockRestore()
  })

  it("logs when saving theme mode fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.saveThemeModeMock.mockRejectedValueOnce(new Error("save theme"))
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Look" }))
    await userEvent.click(await screen.findByRole("radio", { name: "Light" }))
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())
    errorSpy.mockRestore()
  })

  it("logs error when saving menubar icon style fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    state.saveMenubarIconStyleMock.mockRejectedValueOnce(new Error("save menubar icon style failed"))

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Tray" }))
    await userEvent.click(await screen.findByRole("radio", { name: "Battery bars" }))

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to save menubar icon style:", expect.any(Error))
    )
    errorSpy.mockRestore()
  })

  it("shows empty state when all plugins disabled", async () => {
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: ["a", "b"] })
    render(<App />)
    await screen.findByText(/No metrics on dashboard/i)
    expect(screen.getByText("Paused")).toBeInTheDocument()
  })

  it("handles plugin list load failure", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        throw new Error("boom")
      }
      return null
    })
    render(<App />)
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())
    errorSpy.mockRestore()
  })

  it("handles initial batch failure", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.startBatchMock.mockRejectedValueOnce(new Error("fail"))
    render(<App />)
    await waitFor(() => expect(errorSpy).toHaveBeenCalledWith("Failed to start probe batch:", expect.any(Error)))
    errorSpy.mockRestore()
  })


  it("handles enable toggle failures", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: ["b"] })
    state.startBatchMock
      .mockResolvedValueOnce(["a"])
      .mockRejectedValueOnce(new Error("enable fail"))
    state.savePluginSettingsMock.mockRejectedValueOnce(new Error("save fail"))
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Providers" }))
    const checkboxes = await screen.findAllByRole("checkbox")
    const targetCheckbox = checkboxes[checkboxes.length - 1]
    await userEvent.click(targetCheckbox)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it("enables disabled plugin and starts batch", async () => {
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: ["b"] })
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Providers" }))
    const checkboxes = await screen.findAllByRole("checkbox")
    const targetCheckbox = checkboxes[checkboxes.length - 1]
    await userEvent.click(targetCheckbox)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalledWith(["b"]))
  })

  it("logs when saving plugin order fails", async () => {
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })
    state.savePluginSettingsMock.mockRejectedValueOnce(new Error("save order"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Providers" }))
    dndState.latestOnDragEnd?.({ active: { id: "a" }, over: { id: "b" } })
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())
    errorSpy.mockRestore()
  })

  it("handles reordering plugins", async () => {
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Providers" }))
    dndState.latestOnDragEnd?.({ active: { id: "a" }, over: { id: "b" } })
    expect(state.savePluginSettingsMock).toHaveBeenCalled()
  })

  it("coalesces pending tray icon timers on multiple settings changes", async () => {
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })
    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "Providers" }))

    // Toggle then reorder quickly (within debounce window) to force timer replacement.
    const checkboxes = await screen.findAllByRole("checkbox")
    const pluginCheckbox = checkboxes[checkboxes.length - 1]
    await userEvent.click(pluginCheckbox)
    dndState.latestOnDragEnd?.({ active: { id: "a" }, over: { id: "b" } })

    expect(state.savePluginSettingsMock).toHaveBeenCalled()
  })

  it("logs when tray handle cannot be loaded", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.trayGetByIdMock.mockRejectedValueOnce(new Error("no tray"))
    render(<App />)
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())
    errorSpy.mockRestore()
  })

  it("logs when tray gauge resource cannot be resolved", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.resolveResourceMock.mockRejectedValueOnce(new Error("no resource"))
    render(<App />)
    await waitFor(() => expect(errorSpy).toHaveBeenCalled())
    errorSpy.mockRestore()
  })

  it("sets next update to null when changing interval with all plugins disabled", async () => {
    // All plugins disabled
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: ["a", "b"] })
    render(<App />)

    // Go to settings
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])

    // Change interval - this triggers the else branch (enabledIds.length === 0)
    await userEvent.click(await screen.findByRole("radio", { name: "30 min" }))

    expect(state.saveAutoUpdateIntervalMock).toHaveBeenCalledWith(30)
  })

  it("covers interval change branch when plugins exist", async () => {
    // This test ensures the interval change logic is exercised with enabled plugins
    // to cover the if branch (enabledIds.length > 0 sets nextAt)
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })
    render(<App />)

    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])

    // Change interval - this triggers the if branch (enabledIds.length > 0)
    await userEvent.click(await screen.findByRole("radio", { name: "1 hour" }))

    expect(state.saveAutoUpdateIntervalMock).toHaveBeenCalledWith(60)
  })

  it("fires auto-update interval and schedules next", async () => {
    vi.useFakeTimers()
    // Set a very short interval for testing (5 min = 300000ms)
    state.loadAutoUpdateIntervalMock.mockResolvedValueOnce(5)
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a"], disabled: [] })

    render(<App />)

    // Wait for initial setup
    await vi.waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())

    // Clear the initial batch call count
    state.probeHandlers?.onResult({
      providerId: "a",
      displayName: "Alpha",
      iconUrl: "icon-a",
      lines: [{ type: "text", label: "Now", value: "OK" }],
    })

    const initialCalls = state.startBatchMock.mock.calls.length

    // Advance time by 5 minutes to trigger the interval
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)

    // The interval should have fired, calling startBatch again
    await vi.waitFor(() =>
      expect(state.startBatchMock.mock.calls.length).toBeGreaterThan(initialCalls)
    )

    vi.useRealTimers()
  })

  it("logs error when auto-update batch fails", async () => {
    vi.useFakeTimers()
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })

    state.loadAutoUpdateIntervalMock.mockResolvedValueOnce(5)
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a"], disabled: [] })
    state.startBatchMock
      .mockResolvedValueOnce(["a"])
      .mockRejectedValueOnce(new Error("auto-update failed"))

    render(<App />)

    await vi.waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    state.probeHandlers?.onResult({
      providerId: "a",
      displayName: "Alpha",
      iconUrl: "icon-a",
      lines: [{ type: "text", label: "Now", value: "OK" }],
    })

    await vi.advanceTimersByTimeAsync(5 * 60 * 1000)

    await vi.waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to start auto-update batch:", expect.any(Error))
    )

    errorSpy.mockRestore()
    vi.useRealTimers()
  })

  it("logs error when loading auto-update interval fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.loadAutoUpdateIntervalMock.mockRejectedValueOnce(new Error("load interval failed"))
    render(<App />)
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to load auto-update interval:", expect.any(Error))
    )
    errorSpy.mockRestore()
  })

  it("logs error when loading theme mode fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.loadThemeModeMock.mockRejectedValueOnce(new Error("load theme failed"))
    render(<App />)
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to load theme mode:", expect.any(Error))
    )
    errorSpy.mockRestore()
  })

  it("logs error when loading start on login fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.loadStartOnLoginMock.mockRejectedValueOnce(new Error("load start on login failed"))
    render(<App />)
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to load start on login:", expect.any(Error))
    )
    errorSpy.mockRestore()
  })

  it("refreshes all enabled providers when clicking next update label", async () => {
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })
    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    state.probeHandlers?.onResult({
      providerId: "a",
      displayName: "Alpha",
      iconUrl: "icon-a",
      lines: [{ type: "text", label: "Now", value: "OK" }],
    })
    state.probeHandlers?.onResult({
      providerId: "b",
      displayName: "Beta",
      iconUrl: "icon-b",
      lines: [],
    })
    await screen.findByText("OK")

    const initialCalls = state.startBatchMock.mock.calls.length
    const refreshButton = await screen.findByRole("button", { name: /Next update in/i })
    await userEvent.click(refreshButton)

    await waitFor(() =>
      expect(state.startBatchMock.mock.calls.length).toBe(initialCalls + 1)
    )
    const lastCall = state.startBatchMock.mock.calls[state.startBatchMock.mock.calls.length - 1]
    expect(lastCall[0]).toEqual(["a", "b"])
  })

  it("ignores repeated refresh-all clicks while providers are already refreshing", async () => {
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })
    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    state.probeHandlers?.onResult({
      providerId: "a",
      displayName: "Alpha",
      iconUrl: "icon-a",
      lines: [{ type: "text", label: "Now", value: "OK" }],
    })
    state.probeHandlers?.onResult({
      providerId: "b",
      displayName: "Beta",
      iconUrl: "icon-b",
      lines: [],
    })
    await screen.findByText("OK")

    const initialCalls = state.startBatchMock.mock.calls.length
    state.startBatchMock.mockImplementation(() => new Promise(() => { }))

    const refreshButton = await screen.findByRole("button", { name: /Next update in/i })
    await userEvent.click(refreshButton)
    await userEvent.click(refreshButton)
    await userEvent.click(refreshButton)

    await waitFor(() =>
      expect(state.startBatchMock.mock.calls.length).toBe(initialCalls + 1)
    )
    const lastCall = state.startBatchMock.mock.calls[state.startBatchMock.mock.calls.length - 1]
    expect(lastCall[0]).toEqual(["a", "b"])
  })

  it("recovers cleanly after a failed refresh-all batch", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    try {
      state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a"], disabled: [] })
      render(<App />)
      await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
      state.probeHandlers?.onResult({
        providerId: "a",
        displayName: "Alpha",
        iconUrl: "icon-a",
        lines: [{ type: "text", label: "Now", value: "OK" }],
      })
      await screen.findByText("OK")

      state.startBatchMock.mockRejectedValueOnce(new Error("refresh all failed"))
      const refreshButton = await screen.findByRole("button", { name: /Next update in/i })
      await userEvent.click(refreshButton)

      await waitFor(() =>
        expect(errorSpy).toHaveBeenCalledWith("Failed to start refresh batch:", expect.any(Error))
      )
      expect(state.startBatchMock).toHaveBeenCalledTimes(2)

      state.probeHandlers?.onResult({
        providerId: "a",
        displayName: "Alpha",
        iconUrl: "icon-a",
        lines: [{ type: "text", label: "Now", value: "Recovered" }],
      })
      await screen.findByText("Recovered")
    } finally {
      errorSpy.mockRestore()
    }
  })

  it("clears global shortcut via clear button and invokes update_global_shortcut with null", async () => {
    // Start with shortcut enabled
    state.loadGlobalShortcutMock.mockResolvedValueOnce("CommandOrControl+Shift+U")

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    // The shortcut should be displayed
    await screen.findByText(/Cmd \+ Shift \+ U/i)

    // Find and click the clear button (X icon)
    const clearButton = await screen.findByRole("button", { name: /clear shortcut/i })
    await userEvent.click(clearButton)

    // Clearing should save null and invoke update_global_shortcut with null
    await waitFor(() => expect(state.saveGlobalShortcutMock).toHaveBeenCalledWith(null))
    await waitFor(() =>
      expect(state.invokeMock).toHaveBeenCalledWith("update_global_shortcut", {
        shortcut: null,
      })
    )
  })

  it("loads global shortcut from settings on startup", async () => {
    state.loadGlobalShortcutMock.mockResolvedValueOnce("CommandOrControl+Shift+O")

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    // The shortcut should be displayed (formatted version)
    await screen.findByText(/Cmd \+ Shift \+ O/i)
  })

  it("shows placeholder when no shortcut is set", async () => {
    state.loadGlobalShortcutMock.mockResolvedValueOnce(null)

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    // Should show the placeholder text (appears twice: as main text and as hint)
    const placeholders = await screen.findAllByText(/Click to set/i)
    expect(placeholders.length).toBeGreaterThan(0)
  })

  it("logs error when loading global shortcut fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    state.loadGlobalShortcutMock.mockRejectedValueOnce(new Error("load shortcut failed"))

    render(<App />)
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to load global shortcut:", expect.any(Error))
    )

    errorSpy.mockRestore()
  })

  it("logs error when saving global shortcut fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    // Start with a shortcut so we can clear it
    state.loadGlobalShortcutMock.mockResolvedValueOnce("CommandOrControl+Shift+U")
    state.saveGlobalShortcutMock.mockRejectedValueOnce(new Error("save shortcut failed"))

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    // Clear the shortcut to trigger save
    const clearButton = await screen.findByRole("button", { name: /clear shortcut/i })
    await userEvent.click(clearButton)

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to save global shortcut:", expect.any(Error))
    )

    errorSpy.mockRestore()
  })

  it("logs error when update_global_shortcut invoke fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => { })
    // Start with a shortcut so we can clear it
    state.loadGlobalShortcutMock.mockResolvedValueOnce("CommandOrControl+Shift+U")
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "list_plugins") {
        return [
          { id: "a", name: "Alpha", iconUrl: "icon-a", primaryProgressLabel: null, lines: [] },
        ]
      }
      if (cmd === "update_global_shortcut") {
        throw new Error("shortcut registration failed")
      }
      return null
    })

    render(<App />)
    const settingsButtons = await screen.findAllByRole("button", { name: "Settings" })
    await userEvent.click(settingsButtons[0])
    await userEvent.click(await screen.findByRole("button", { name: "More" }))

    // Clear the shortcut to trigger invoke
    const clearButton = await screen.findByRole("button", { name: /clear shortcut/i })
    await userEvent.click(clearButton)

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith("Failed to update global shortcut:", expect.any(Error))
    )

    errorSpy.mockRestore()
  })

  it("queues a follow-up tray update when render is in-flight", async () => {
    vi.useFakeTimers()

    try {
      let resolveFirstRender: ((value: unknown) => void) | null = null
      const firstRender = new Promise<unknown>((resolve) => {
        resolveFirstRender = resolve
      })

      state.invokeMock.mockImplementationOnce(async (cmd: string) => {
        if (cmd === "get_platform") return "macos"
        if (cmd === "list_plugins") {
          return [
            {
              id: "a",
              name: "Alpha",
              iconUrl: "icon-a",
              primaryCandidates: ["Session"],
              lines: [{ type: "progress", label: "Session", scope: "overview" }],
            },
          ]
        }
        return null
      })
      state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a"], disabled: [] })
      state.renderTrayBarsIconMock
        .mockReturnValueOnce(firstRender)
        .mockResolvedValueOnce({})

      render(<App />)
      await vi.waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
      await vi.waitFor(() => expect(state.trayGetByIdMock).toHaveBeenCalled())
      await vi.waitFor(() =>
        expect(state.renderTrayBarsIconMock).toHaveBeenCalledWith(expect.objectContaining({
          sizePx: expect.any(Number),
          style: "provider",
          providerIconUrl: "icon-a",
          percentText: "--%",
          hideIcon: false,
        }))
      )

      state.probeHandlers?.onResult({
        providerId: "a",
        displayName: "Alpha",
        iconUrl: "icon-a",
        lines: [{ type: "progress", label: "Session", used: 20, limit: 100, format: { kind: "percent" } }],
      })
      await vi.advanceTimersByTimeAsync(600)
      expect(state.renderTrayBarsIconMock).toHaveBeenCalledTimes(1)

      resolveFirstRender?.({})
      await Promise.resolve()
      await vi.advanceTimersByTimeAsync(1)
      await vi.waitFor(() => expect(state.renderTrayBarsIconMock).toHaveBeenCalledTimes(2))
    } finally {
      vi.useRealTimers()
    }
  })

  it("waits for tray resource before initial provider tray update", async () => {
    let resolveResourcePath: ((value: string) => void) | null = null
    state.resolveResourceMock.mockReturnValueOnce(new Promise<string>((resolve) => {
      resolveResourcePath = resolve
    }))

    render(<App />)
    await waitFor(() => expect(state.trayGetByIdMock).toHaveBeenCalled())
    expect(state.traySetIconMock).not.toHaveBeenCalled()

    resolveResourcePath?.("/resource/icons/tray-icon.png")

    await waitFor(() => expect(state.traySetIconMock).toHaveBeenCalledWith({}))
    expect(state.traySetIconAsTemplateMock).toHaveBeenCalledWith(false)
    expect(state.traySetTitleMock).toHaveBeenCalledWith(null)
  })

  it("clears pending tray timer on unmount", async () => {
    vi.useFakeTimers()

    try {
      state.invokeMock.mockImplementationOnce(async (cmd: string) => {
        if (cmd === "get_platform") return "macos"
        if (cmd === "list_plugins") {
          return [
            {
              id: "a",
              name: "Alpha",
              iconUrl: "icon-a",
              primaryCandidates: ["Session"],
              lines: [{ type: "progress", label: "Session", scope: "overview" }],
            },
          ]
        }
        return null
      })
      state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a"], disabled: [] })

      const { unmount } = render(<App />)
      await vi.waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())

      state.renderTrayBarsIconMock.mockClear()
      state.probeHandlers?.onResult({
        providerId: "a",
        displayName: "Alpha",
        iconUrl: "icon-a",
        lines: [{ type: "progress", label: "Session", used: 30, limit: 100, format: { kind: "percent" } }],
      })

      unmount()
      await vi.advanceTimersByTimeAsync(600)

      expect(state.renderTrayBarsIconMock).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it("updates tray icon without requestAnimationFrame (regression test for hidden panel)", async () => {
    vi.useFakeTimers()
    const originalRaf = window.requestAnimationFrame
    try {
      const rafSpy = vi.fn()
      window.requestAnimationFrame = rafSpy

      state.invokeMock.mockImplementationOnce(async (cmd: string) => {
        if (cmd === "get_platform") return "macos"
        if (cmd === "list_plugins") {
          return [
            {
              id: "a",
              name: "Alpha",
              iconUrl: "icon-a",
              primaryProgressLabel: "Session",
              lines: [{ type: "progress", label: "Session", scope: "overview" }],
            },
          ]
        }
        return null
      })
      state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a"], disabled: [] })

      render(<App />)
      await vi.waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
      await vi.waitFor(() => expect(state.trayGetByIdMock).toHaveBeenCalled())

      state.traySetIconMock.mockClear()

      state.probeHandlers?.onResult({
        providerId: "a",
        displayName: "Alpha",
        iconUrl: "icon-a",
        lines: [{ type: "progress", label: "Session", used: 50, limit: 100, format: { kind: "percent" } }],
      })

      await vi.advanceTimersByTimeAsync(600)

      expect(rafSpy).not.toHaveBeenCalled()
      expect(state.traySetIconMock).toHaveBeenCalled()
    } finally {
      window.requestAnimationFrame = originalRaf
      vi.useRealTimers()
    }
  })

  it("includes all enabled providers in tray tooltip even when pinnedMetricIds only lists one", async () => {
    useModernLayoutStore.setState({
      ...EMPTY_MODERN_LAYOUT,
      hydrated: true,
      initialized: true,
      pinnedMetricIds: ["a::Session"],
      providerOrder: ["a", "b"],
    })
    state.invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_platform") return "macos"
      if (cmd === "is_panel_pinned") return false
      if (cmd === "list_provider_accounts") return []
      if (cmd === "list_plugins") {
        return [
          {
            id: "a",
            name: "Alpha",
            iconUrl: "icon-a",
            primaryCandidates: ["Session"],
            lines: [{ type: "progress", label: "Session", scope: "overview" }],
          },
          {
            id: "b",
            name: "Beta",
            iconUrl: "icon-b",
            primaryCandidates: ["Weekly"],
            lines: [{ type: "progress", label: "Weekly", scope: "overview" }],
          },
        ]
      }
      return null
    })
    state.loadPluginSettingsMock.mockResolvedValueOnce({ order: ["a", "b"], disabled: [] })

    render(<App />)
    await waitFor(() => expect(state.startBatchMock).toHaveBeenCalled())
    await waitFor(() => expect(state.trayGetByIdMock).toHaveBeenCalled())

    state.traySetTooltipMock.mockClear()
    state.probeHandlers?.onResult({
      providerId: "a",
      displayName: "Alpha",
      iconUrl: "icon-a",
      lines: [{ type: "progress", label: "Session", used: 25, limit: 100, format: { kind: "percent" } }],
    })
    state.probeHandlers?.onResult({
      providerId: "b",
      displayName: "Beta",
      iconUrl: "icon-b",
      lines: [{ type: "progress", label: "Weekly", used: 40, limit: 100, format: { kind: "percent" } }],
    })

    await waitFor(
      () => {
        const calls = state.traySetTooltipMock.mock.calls.map((c) => String(c[0] ?? ""))
        const matched = calls.find((tip) => tip.includes("Alpha") && tip.includes("Beta"))
        expect(matched).toBeTruthy()
      },
      { timeout: 3000 },
    )
  })

  it("toggles pin state via footer button, invokes set_panel_pinned, persists, and prevents Escape hide while pinned", async () => {
    state.isTauriMock.mockReturnValue(true)
    render(<App />)

    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("is_panel_pinned"))

    const pinButton = await screen.findByRole("button", { name: "Pin window" })
    expect(pinButton).toHaveAttribute("aria-pressed", "false")

    await userEvent.click(pinButton)

    await waitFor(() => {
      expect(pinButton).toHaveAttribute("aria-pressed", "true")
      expect(state.invokeMock).toHaveBeenCalledWith("set_panel_pinned", { pinned: true })
      expect(state.savePanelPinnedMock).toHaveBeenCalledWith(true)
    })

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    expect(state.invokeMock).not.toHaveBeenCalledWith("hide_panel")

    await userEvent.click(pinButton)
    await waitFor(() => {
      expect(pinButton).toHaveAttribute("aria-pressed", "false")
      expect(state.invokeMock).toHaveBeenCalledWith("set_panel_pinned", { pinned: false })
      expect(state.savePanelPinnedMock).toHaveBeenCalledWith(false)
    })

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    await waitFor(() => expect(state.invokeMock).toHaveBeenCalledWith("hide_panel"))
  })
})
