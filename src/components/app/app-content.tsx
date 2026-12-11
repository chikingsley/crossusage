import type { ReactNode } from "react"
import { useShallow } from "zustand/react/shallow"
import { SettingsPage, type ProviderAccountCredentialInput } from "@/pages/settings"
import type { SettingsPluginState } from "@/hooks/app/use-settings-plugin-list"
import type { TraySettingsPreview } from "@/hooks/app/use-tray-icon"
import { useAppPreferencesStore } from "@/stores/app-preferences-store"
import type {
  AutoUpdateIntervalMinutes,
  DisplayMode,
  GlobalShortcut,
  MenubarIconStyle,
  ModernDensity,
  ResetTimerDisplayMode,
  ThemeMode,
  TimeFormatMode,
  AppLocale,
  DisplayCurrency,
  UIScale,
  UsageAlertSound,
  UsageAlertThreshold,
} from "@/lib/settings"

type AppContentDerivedProps = {
  settingsPlugins: SettingsPluginState[]
  customizeContent?: ReactNode
}

export type AppContentActionProps = {
  onRetryPlugin: (id: string) => void
  onReorder: (orderedIds: string[]) => void
  onToggle: (id: string) => void
  onTrayLineToggle: (id: string, lineLabel: string, checked: boolean) => void
  onDashboardMetricToggle: (metricId: string, checked: boolean, allLabels: string[]) => void
  onProviderDashboardMetrics: (pluginId: string, allLabels: string[], enabled: boolean) => void
  onAddProviderAccount: (baseProviderId: string, input: ProviderAccountCredentialInput) => void
  onUpdateProviderAccountCredentials: (id: string, input: ProviderAccountCredentialInput) => void
  onRenameProviderAccount: (id: string, label: string) => void
  onRemoveProviderAccount: (id: string) => void
  onAutoUpdateIntervalChange: (value: AutoUpdateIntervalMinutes) => void
  onThemeModeChange: (mode: ThemeMode) => void
  onModernDensityChange: (density: ModernDensity) => void
  onDisplayModeChange: (mode: DisplayMode) => void
  onResetTimerDisplayModeChange: (mode: ResetTimerDisplayMode) => void
  onResetTimerDisplayModeToggle: () => void
  onTimeFormatModeChange: (mode: TimeFormatMode) => void
  onAppLocaleChange: (locale: AppLocale) => void
  onDisplayCurrencyChange: (currency: DisplayCurrency) => void
  onMenubarIconStyleChange: (value: MenubarIconStyle) => void
  onPreferMenubarWeeklyLimitChange: (value: boolean) => void
  traySettingsPreview: TraySettingsPreview
  onGlobalShortcutChange: (value: GlobalShortcut) => void
  onStartHiddenChange: (value: boolean) => void
  onStartOnLoginChange: (value: boolean) => void
  startOnLoginError?: string | null
  onUsageAlertEnabledChange: (value: boolean) => void
  onUsageAlertThresholdChange: (value: UsageAlertThreshold) => void
  onUsageAlertCustomThresholdChange: (value: number | null) => void
  onUsageAlertSoundChange: (value: UsageAlertSound) => void
  onUsagePaceAlertEnabledChange: (value: boolean) => void
  onUsageSpikeAlertEnabledChange: (value: boolean) => void
  onUsageSpikeAlertThresholdPctChange: (value: import("@/lib/settings").UsageSpikeAlertThresholdPct) => void
  onUIScaleChange: (value: UIScale) => void
  onShowAccountIdentityChange: (value: boolean) => void
  onSetTrayReadout: (pluginId: string, lineLabel: string) => void
  onRefreshAll?: () => void
  cursorRequestsLineAvailable: boolean | null
}

export type AppContentProps = AppContentDerivedProps & AppContentActionProps

export function AppContent({
  settingsPlugins,
  customizeContent,
  onReorder,
  onToggle,
  onTrayLineToggle,
  onAddProviderAccount,
  onUpdateProviderAccountCredentials,
  onRenameProviderAccount,
  onRemoveProviderAccount,
  onAutoUpdateIntervalChange,
  onThemeModeChange,
  onModernDensityChange,
  onDisplayModeChange,
  onResetTimerDisplayModeChange,
  onTimeFormatModeChange,
  onAppLocaleChange,
  onDisplayCurrencyChange,
  onMenubarIconStyleChange,
  onPreferMenubarWeeklyLimitChange,
  traySettingsPreview,
  onGlobalShortcutChange,
  onStartHiddenChange,
  onStartOnLoginChange,
  startOnLoginError,
  onUsageAlertEnabledChange,
  onUsageAlertThresholdChange,
  onUsageAlertCustomThresholdChange,
  onUsageAlertSoundChange,
  onUsagePaceAlertEnabledChange,
  onUsageSpikeAlertEnabledChange,
  onUsageSpikeAlertThresholdPctChange,
  onUIScaleChange,
  onShowAccountIdentityChange,
  onSetTrayReadout,
  onRefreshAll,
  cursorRequestsLineAvailable,
}: AppContentProps) {
  const {
    displayMode,
    resetTimerDisplayMode,
    timeFormatMode,
    appLocale,
    displayCurrency,
    menubarIconStyle,
    preferMenubarWeeklyLimit,
    autoUpdateInterval,
    globalShortcut,
    themeMode,
    startHidden,
    startOnLogin,
    usageAlertEnabled,
    usageAlertThreshold,
    customUsageAlertThreshold,
    usageAlertSound,
    usagePaceAlertEnabled,
    usageSpikeAlertEnabled,
    usageSpikeAlertThresholdPct,
    uiScale,
    showAccountIdentity,
    modernDensity,
  } = useAppPreferencesStore(
    useShallow((state) => ({
      displayMode: state.displayMode,
      resetTimerDisplayMode: state.resetTimerDisplayMode,
      timeFormatMode: state.timeFormatMode,
      appLocale: state.appLocale,
      displayCurrency: state.displayCurrency,
      menubarIconStyle: state.menubarIconStyle,
      preferMenubarWeeklyLimit: state.preferMenubarWeeklyLimit,
      autoUpdateInterval: state.autoUpdateInterval,
      globalShortcut: state.globalShortcut,
      themeMode: state.themeMode,
      startHidden: state.startHidden,
      startOnLogin: state.startOnLogin,
      usageAlertEnabled: state.usageAlertEnabled,
      usageAlertThreshold: state.usageAlertThreshold,
      customUsageAlertThreshold: state.customUsageAlertThreshold,
      usageAlertSound: state.usageAlertSound,
      usagePaceAlertEnabled: state.usagePaceAlertEnabled,
      usageSpikeAlertEnabled: state.usageSpikeAlertEnabled,
      usageSpikeAlertThresholdPct: state.usageSpikeAlertThresholdPct,
      uiScale: state.uiScale,
      showAccountIdentity: state.showAccountIdentity,
      modernDensity: state.modernDensity,
    }))
  )

  return (
    <div key="settings" className="motion-view">
      <SettingsPage
        plugins={settingsPlugins}
        onReorder={onReorder}
        onToggle={onToggle}
        onTrayLineToggle={onTrayLineToggle}
        onAddProviderAccount={onAddProviderAccount}
        onUpdateProviderAccountCredentials={onUpdateProviderAccountCredentials}
        onRenameProviderAccount={onRenameProviderAccount}
        onRemoveProviderAccount={onRemoveProviderAccount}
        autoUpdateInterval={autoUpdateInterval}
        onAutoUpdateIntervalChange={onAutoUpdateIntervalChange}
        themeMode={themeMode}
        onThemeModeChange={onThemeModeChange}
        modernDensity={modernDensity}
        onModernDensityChange={onModernDensityChange}
        displayMode={displayMode}
        onDisplayModeChange={onDisplayModeChange}
        resetTimerDisplayMode={resetTimerDisplayMode}
        onResetTimerDisplayModeChange={onResetTimerDisplayModeChange}
        timeFormatMode={timeFormatMode}
        onTimeFormatModeChange={onTimeFormatModeChange}
        appLocale={appLocale}
        onAppLocaleChange={onAppLocaleChange}
        displayCurrency={displayCurrency}
        onDisplayCurrencyChange={onDisplayCurrencyChange}
        menubarIconStyle={menubarIconStyle}
        onMenubarIconStyleChange={onMenubarIconStyleChange}
        preferMenubarWeeklyLimit={preferMenubarWeeklyLimit}
        onPreferMenubarWeeklyLimitChange={onPreferMenubarWeeklyLimitChange}
        traySettingsPreview={traySettingsPreview}
        globalShortcut={globalShortcut}
        onGlobalShortcutChange={onGlobalShortcutChange}
        startHidden={startHidden}
        onStartHiddenChange={onStartHiddenChange}
        startOnLogin={startOnLogin}
        onStartOnLoginChange={onStartOnLoginChange}
        startOnLoginError={startOnLoginError}
        usageAlertEnabled={usageAlertEnabled}
        onUsageAlertEnabledChange={onUsageAlertEnabledChange}
        usageAlertThreshold={usageAlertThreshold}
        onUsageAlertThresholdChange={onUsageAlertThresholdChange}
        customUsageAlertThreshold={customUsageAlertThreshold}
        onUsageAlertCustomThresholdChange={onUsageAlertCustomThresholdChange}
        usageAlertSound={usageAlertSound}
        onUsageAlertSoundChange={onUsageAlertSoundChange}
        usagePaceAlertEnabled={usagePaceAlertEnabled}
        onUsagePaceAlertEnabledChange={onUsagePaceAlertEnabledChange}
        usageSpikeAlertEnabled={usageSpikeAlertEnabled}
        onUsageSpikeAlertEnabledChange={onUsageSpikeAlertEnabledChange}
        usageSpikeAlertThresholdPct={usageSpikeAlertThresholdPct}
        onUsageSpikeAlertThresholdPctChange={onUsageSpikeAlertThresholdPctChange}
        uiScale={uiScale}
        onUIScaleChange={onUIScaleChange}
        showAccountIdentity={showAccountIdentity}
        onShowAccountIdentityChange={onShowAccountIdentityChange}
        onSetTrayReadout={onSetTrayReadout}
        onRefreshAll={onRefreshAll}
        cursorRequestsLineAvailable={cursorRequestsLineAvailable}
        customizeContent={customizeContent}
      />
    </div>
  )
}
