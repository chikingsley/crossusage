import { cleanup, render, screen, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const tauriMocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  isTauri: vi.fn(() => true),
}))

vi.mock("@dnd-kit/core", () => ({
  DndContext: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  closestCenter: vi.fn(),
  PointerSensor: class {},
  KeyboardSensor: class {},
  useSensor: vi.fn(() => ({})),
  useSensors: vi.fn(() => []),
}))

vi.mock("@dnd-kit/sortable", () => ({
  arrayMove: <T,>(items: T[]) => items,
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

vi.mock("@tauri-apps/plugin-opener", () => ({
  openUrl: vi.fn(() => Promise.resolve()),
}))

vi.mock("@tauri-apps/api/core", () => ({
  invoke: tauriMocks.invoke,
  isTauri: tauriMocks.isTauri,
}))

vi.mock("@tauri-apps/plugin-autostart", () => ({
  disable: vi.fn(() => Promise.resolve()),
}))

import { I18nProvider } from "@/components/i18n-provider"
import { SettingsPage } from "@/pages/settings"

function buildProps(onRefreshAll = vi.fn()): React.ComponentProps<typeof SettingsPage> {
  return {
    plugins: [
      {
        id: "claude",
        baseProviderId: "claude",
        name: "Claude",
        enabled: true,
        primaryCandidates: [],
        trayReadoutLabels: [],
        trayLines: [],
      },
    ],
    onReorder: vi.fn(),
    onToggle: vi.fn(),
    onTrayLineToggle: vi.fn(),
    onAddProviderAccount: vi.fn(),
    onUpdateProviderAccountCredentials: vi.fn(),
    onRenameProviderAccount: vi.fn(),
    onRemoveProviderAccount: vi.fn(),
    autoUpdateInterval: 15 as const,
    onAutoUpdateIntervalChange: vi.fn(),
    themeMode: "system" as const,
    onThemeModeChange: vi.fn(),
    modernDensity: "regular" as const,
    onModernDensityChange: vi.fn(),
    displayMode: "used" as const,
    onDisplayModeChange: vi.fn(),
    resetTimerDisplayMode: "relative" as const,
    onResetTimerDisplayModeChange: vi.fn(),
    timeFormatMode: "auto" as const,
    onTimeFormatModeChange: vi.fn(),
    appLocale: "auto" as const,
    onAppLocaleChange: vi.fn(),
    displayCurrency: "auto" as const,
    onDisplayCurrencyChange: vi.fn(),
    menubarIconStyle: "provider" as const,
    onMenubarIconStyleChange: vi.fn(),
    preferMenubarWeeklyLimit: false,
    onPreferMenubarWeeklyLimitChange: vi.fn(),
    traySettingsPreview: {
      bars: [{ id: "claude", items: [{ label: "Primary", fraction: 0.4 }] }],
      providerBars: [{ id: "claude", items: [{ label: "Primary", fraction: 0.4 }] }],
      providerIconUrl: "icon-claude",
      providerIconUrls: { claude: "icon-claude" },
      providerPercentText: "40%",
    },
    globalShortcut: null,
    onGlobalShortcutChange: vi.fn(),
    startHidden: false,
    onStartHiddenChange: vi.fn(),
    startOnLogin: false,
    onStartOnLoginChange: vi.fn(),
    usageAlertEnabled: false,
    onUsageAlertEnabledChange: vi.fn(),
    usageAlertThreshold: 20 as const,
    onUsageAlertThresholdChange: vi.fn(),
    customUsageAlertThreshold: null,
    onUsageAlertCustomThresholdChange: vi.fn(),
    usageAlertSound: "Basso" as const,
    onUsageAlertSoundChange: vi.fn(),
    usagePaceAlertEnabled: true,
    onUsagePaceAlertEnabledChange: vi.fn(),
    usageSpikeAlertEnabled: false,
    onUsageSpikeAlertEnabledChange: vi.fn(),
    usageSpikeAlertThresholdPct: 50 as const,
    onUsageSpikeAlertThresholdPctChange: vi.fn(),
    uiScale: "normal" as const,
    onUIScaleChange: vi.fn(),
    showAccountIdentity: true,
    onShowAccountIdentityChange: vi.fn(),
    cursorRequestsLineAvailable: null,
    onSetTrayReadout: vi.fn(),
    onRefreshAll,
  }
}

describe("SettingsPage RemoteProbeHostSection", () => {
  afterEach(() => {
    cleanup()
  })

  beforeEach(() => {
    tauriMocks.isTauri.mockReturnValue(true)
    tauriMocks.invoke.mockReset()
    tauriMocks.invoke.mockImplementation((cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "get_remote_host_config") {
        return Promise.resolve({ url: "http://100.64.0.10:6737", token: "tok1" })
      }
      if (cmd === "test_remote_host_connection") {
        return Promise.resolve({
          ok: true,
          version: "1.6.1",
          providers: ["claude", "opencode-go"],
          cachedCount: 2,
          updatedAtMs: 1700000000000,
        })
      }
      if (cmd === "set_remote_host_config") {
        return Promise.resolve({
          url: String(args?.url ?? "").replace(/\/+$/, ""),
          token: String(args?.token ?? "").trim(),
        })
      }
      if (cmd === "get_log_level") return Promise.resolve("info")
      if (cmd === "get_os_diagnostics") return Promise.resolve(null)
      return Promise.resolve(undefined)
    })
  })

  it("loads remote config, tests connection, saves, and clears", async () => {
    const user = userEvent.setup()
    const onRefreshAll = vi.fn()
    render(
      <I18nProvider>
        <SettingsPage {...buildProps(onRefreshAll)} />
      </I18nProvider>,
    )

    await user.click(screen.getByRole("button", { name: "Providers" }))

    const urlInput = (await screen.findByLabelText("Remote URL")) as HTMLInputElement
    const tokenInput = screen.getByLabelText("Bearer Token (optional)") as HTMLInputElement

    await waitFor(() => {
      expect(urlInput.value).toBe("http://100.64.0.10:6737")
      expect(tokenInput.value).toBe("tok1")
    })

    await user.click(screen.getByRole("button", { name: "Test Connection" }))
    expect(
      await screen.findByText(/Connected: v1\.6\.1, 2 providers \(claude, opencode-go\), 2 cached/),
    ).toBeInTheDocument()

    await user.clear(urlInput)
    await user.type(urlInput, "http://100.64.0.20:6737/")
    await user.click(screen.getByRole("button", { name: "Save Remote Host" }))

    await waitFor(() => {
      expect(tauriMocks.invoke).toHaveBeenCalledWith("set_remote_host_config", {
        url: "http://100.64.0.20:6737/",
        token: "tok1",
      })
    })
    expect(onRefreshAll).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole("button", { name: "Clear Remote Host" }))
    await waitFor(() => {
      expect(tauriMocks.invoke).toHaveBeenCalledWith("set_remote_host_config", {
        url: "",
        token: "",
      })
    })
    expect(urlInput.value).toBe("")
    expect(tokenInput.value).toBe("")
    expect(onRefreshAll).toHaveBeenCalledTimes(2)
  })
})
