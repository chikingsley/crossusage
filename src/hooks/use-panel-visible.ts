import { useEffect } from "react"
import { invoke, isTauri } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"
import { useAppUiStore } from "@/stores/app-ui-store"

/**
 * Syncs native window visibility (`panel:visibility`) with `useAppUiStore.panelVisible`
 * and toggles `html.panel-hidden` so animations/timers burn 0% CPU/GPU while in tray.
 */
export function usePanelVisibilitySync() {
  const panelVisible = useAppUiStore((state) => state.panelVisible)
  const setPanelVisible = useAppUiStore((state) => state.setPanelVisible)

  useEffect(() => {
    if (typeof document === "undefined") return
    document.documentElement.classList.toggle("panel-hidden", !panelVisible)
  }, [panelVisible])

  useEffect(() => {
    if (!isTauri()) return
    let cancelled = false
    let unlisten: (() => void) | undefined

    void listen<boolean>("panel:visibility", (event) => {
      if (!cancelled) {
        setPanelVisible(Boolean(event.payload))
      }
    }).then((stop) => {
      if (cancelled) {
        stop()
      } else {
        unlisten = stop
      }
    })

    void invoke<boolean>("is_panel_visible")
      .then((visible) => {
        if (!cancelled) {
          setPanelVisible(Boolean(visible))
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
      unlisten?.()
    }
  }, [setPanelVisible])
}
