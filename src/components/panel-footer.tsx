import { useMemo } from "react";
import { Pin, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AboutDialog } from "@/components/about-dialog";
import { fireMotionShock } from "@/components/motion-field";
import type { UpdateStatus } from "@/hooks/use-app-update";
import { useNowTicker } from "@/hooks/use-now-ticker";
import { cn } from "@/lib/utils";

interface PanelFooterProps {
  version: string;
  autoUpdateNextAt: number | null;
  updateStatus: UpdateStatus;
  onUpdateInstall: () => void;
  onUpdateCheck: () => void;
  onRefreshAll?: () => void;
  settingsOpen?: boolean;
  onToggleSettings?: () => void;
  showDivider?: boolean;
  panelPinned?: boolean;
  onTogglePin?: () => void;
  showAbout: boolean;
  onShowAbout: () => void;
  onCloseAbout: () => void;
}

function UpdateStatusDisplay({
  updateStatus,
  onUpdateInstall,
  onUpdateCheck,
}: {
  updateStatus: UpdateStatus;
  onUpdateInstall: () => void;
  onUpdateCheck: () => void;
}) {
  const { t } = useTranslation();
  switch (updateStatus.status) {
    case "downloading":
      return (
        <span className="text-[11px] text-muted-foreground">
          {updateStatus.progress >= 0
            ? t("footer.downloadingUpdate", { progress: updateStatus.progress })
            : t("footer.downloadingUpdatePending")}
        </span>
      );
    case "ready":
      return (
        <button
          type="button"
          onClick={onUpdateInstall}
          title={t("footer.restartToInstall", { version: updateStatus.version })}
          className="text-[11px] font-medium text-primary hover:text-primary/90 hover:underline underline-offset-2 transition-colors cursor-pointer text-left"
        >
          {t("footer.readyToUpdate")}
        </button>
      );
    case "installing":
      return (
        <span className="text-[11px] text-muted-foreground">{t("footer.installing")}</span>
      );
    case "error":
      if (updateStatus.message === "Update check failed") {
        return (
          <button
            type="button"
            onClick={onUpdateCheck}
            className="text-[11px] text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            title={updateStatus.message}
          >
            {t("footer.updatesSoon")}
          </button>
        );
      }
      return (
        <span className="text-[11px] text-destructive" title={updateStatus.message}>
          {t("footer.updateFailed")}
        </span>
      );
    default:
      return null;
  }
}

export function PanelFooter({
  version,
  autoUpdateNextAt,
  updateStatus,
  onUpdateInstall,
  onUpdateCheck,
  onRefreshAll,
  settingsOpen = false,
  onToggleSettings,
  showDivider = false,
  panelPinned = false,
  onTogglePin,
  showAbout,
  onCloseAbout,
}: PanelFooterProps) {
  const { t } = useTranslation();
  const now = useNowTicker({
    enabled: Boolean(autoUpdateNextAt),
    resetKey: autoUpdateNextAt,
  });

  const countdownLabel = useMemo(() => {
    if (!autoUpdateNextAt) return "Paused";
    const remainingMs = Math.max(0, autoUpdateNextAt - now);
    const totalSeconds = Math.ceil(remainingMs / 1000);
    if (totalSeconds >= 60) {
      const minutes = Math.ceil(totalSeconds / 60);
      return `Next update in ${minutes}m`;
    }
    return `Next update in ${totalSeconds}s`;
  }, [autoUpdateNextAt, now]);

  return (
    <>
      <div className={cn("flex items-center gap-2 h-8", showDivider ? "pt-1 border-t border-border-subtle" : "pt-0.5")}>
        <div className="flex items-center gap-2 min-w-0">
          {onToggleSettings || onTogglePin ? (
            <div className="flex items-center gap-1 shrink-0">
              {onToggleSettings ? (
                <button
                  type="button"
                  onClick={onToggleSettings}
                  aria-label={t("modern.settings")}
                  aria-pressed={settingsOpen}
                  title={settingsOpen ? t("modern.dashboard") : t("modern.settings")}
                  className={cn(
                    "inline-flex items-center justify-center h-7 w-7 rounded-[6px] transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.95] cursor-pointer shrink-0",
                    settingsOpen
                      ? "bg-foreground/[0.09] text-foreground ring-1 ring-inset ring-foreground/[0.12]"
                      : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.06]",
                  )}
                >
                  <Settings className="h-3.5 w-3.5" aria-hidden />
                </button>
              ) : null}
              {onTogglePin ? (
                <button
                  type="button"
                  onClick={onTogglePin}
                  aria-label="Pin window"
                  aria-pressed={panelPinned}
                  title={panelPinned ? "Unpin window" : "Pin window"}
                  className={cn(
                    "inline-flex items-center justify-center h-7 w-7 rounded-[6px] transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.95] cursor-pointer shrink-0",
                    panelPinned
                      ? "bg-foreground/[0.09] text-foreground ring-1 ring-inset ring-foreground/[0.12] hover:bg-foreground/[0.13]"
                      : "text-muted-foreground hover:text-foreground hover:bg-foreground/[0.06]",
                  )}
                >
                  <Pin
                    className={cn(
                      "h-3.5 w-3.5 transition-transform duration-150 ease-out",
                      panelPinned ? "rotate-0" : "rotate-45",
                    )}
                    aria-hidden
                  />
                </button>
              ) : null}
            </div>
          ) : null}
          <UpdateStatusDisplay
            updateStatus={updateStatus}
            onUpdateInstall={onUpdateInstall}
            onUpdateCheck={onUpdateCheck}
          />
        </div>
        <div
          className={cn(
            "group flex-1 self-stretch flex items-center justify-center",
            panelPinned && "cursor-grab active:cursor-grabbing",
          )}
          {...(panelPinned ? { "data-tauri-drag-region": "", title: "Drag to move window" } : {})}
        >
          {panelPinned ? (
            <span
              aria-hidden
              className="pointer-events-none h-[3px] w-7 rounded-full bg-foreground/15 group-hover:bg-foreground/30 transition-colors"
            />
          ) : null}
        </div>
        {autoUpdateNextAt !== null && onRefreshAll ? (
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.blur()
              fireMotionShock()
              onRefreshAll()
            }}
            className="text-[11px] text-muted-foreground tabular-nums hover:text-foreground px-1.5 py-0.5 -mr-1.5 rounded-[5px] hover:bg-foreground/[0.06] cursor-pointer motion-tick shrink-0"
            title="Refresh now"
          >
            {countdownLabel}
          </button>
        ) : (
          <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
            {countdownLabel}
          </span>
        )}
      </div>
      {showAbout && (
        <AboutDialog version={version} onClose={onCloseAbout} />
      )}
    </>
  );
}
