import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { settingsPageMock } = vi.hoisted(() => ({
  settingsPageMock: vi.fn(),
}))

vi.mock("@/pages/settings", () => ({
  SettingsPage: (props: unknown) => {
    settingsPageMock(props)
    return <div data-testid="settings-page" />
  },
}))

import { AppContent, type AppContentProps } from "@/components/app/app-content"
import { useAppPreferencesStore } from "@/stores/app-preferences-store"

function createProps(): AppContentProps {
  return {
    settingsPlugins: [],
    onRetryPlugin: vi.fn(),
    onReorder: vi.fn(),
    onToggle: vi.fn(),
    onDashboardMetricToggle: vi.fn(),
    onProviderDashboardMetrics: vi.fn(),
    onAddProviderAccount: vi.fn(),
    onUpdateProviderAccountCredentials: vi.fn(),
    onRenameProviderAccount: vi.fn(),
    onRemoveProviderAccount: vi.fn(),
    onAutoUpdateIntervalChange: vi.fn(),
    onThemeModeChange: vi.fn(),
    onModernDensityChange: vi.fn(),
    onDisplayModeChange: vi.fn(),
    onResetTimerDisplayModeChange: vi.fn(),
    onResetTimerDisplayModeToggle: vi.fn(),
    onAppLocaleChange: vi.fn(),
    onDisplayCurrencyChange: vi.fn(),
    onMenubarIconStyleChange: vi.fn(),
    onPreferMenubarWeeklyLimitChange: vi.fn(),
    traySettingsPreview: {
      bars: [],
      providerBars: [],
      providerIconUrls: {},
      providerPercentText: "--%",
    },
    onGlobalShortcutChange: vi.fn(),
    onStartHiddenChange: vi.fn(),
    onStartOnLoginChange: vi.fn(),
    onTimeFormatModeChange: vi.fn(),
    onTrayLineToggle: vi.fn(),
    onUsageAlertEnabledChange: vi.fn(),
    onUsageAlertThresholdChange: vi.fn(),
    onUsageAlertCustomThresholdChange: vi.fn(),
    onUsageAlertSoundChange: vi.fn(),
    onUsagePaceAlertEnabledChange: vi.fn(),
    onUsageSpikeAlertEnabledChange: vi.fn(),
    onUsageSpikeAlertThresholdPctChange: vi.fn(),
    onUIScaleChange: vi.fn(),
    onShowAccountIdentityChange: vi.fn(),
    onSetTrayReadout: vi.fn(),
    cursorRequestsLineAvailable: null,
  }
}

describe("AppContent", () => {
  beforeEach(() => {
    settingsPageMock.mockReset()
    useAppPreferencesStore.getState().resetState()
  })

  it("renders settings page directly", () => {
    render(<AppContent {...createProps()} />)

    expect(screen.getByTestId("settings-page")).toBeInTheDocument()
    expect(settingsPageMock).toHaveBeenCalledTimes(1)
  })

  it("passes account identity visibility to settings page", () => {
    const prefs = useAppPreferencesStore.getState()
    prefs.setShowAccountIdentity(false)

    render(<AppContent {...createProps()} />)
    expect(settingsPageMock).toHaveBeenCalledWith(
      expect.objectContaining({ showAccountIdentity: false })
    )
  })
})
