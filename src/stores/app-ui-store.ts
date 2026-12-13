import { create } from "zustand"

export type ActiveView = "home" | "settings" | string

type AppUiStore = {
  activeView: ActiveView
  showAbout: boolean
  panelVisible: boolean
  panelPinned: boolean
  setActiveView: (view: ActiveView) => void
  setShowAbout: (value: boolean) => void
  setPanelVisible: (value: boolean) => void
  setPanelPinned: (value: boolean) => void
  resetState: () => void
}

const initialState = {
  activeView: "home" as ActiveView,
  showAbout: false,
  panelVisible: true,
  panelPinned: false,
}

export const useAppUiStore = create<AppUiStore>((set) => ({
  ...initialState,
  setActiveView: (view) => set({ activeView: view }),
  setShowAbout: (value) => set({ showAbout: value }),
  setPanelVisible: (value) => set({ panelVisible: value }),
  setPanelPinned: (value) => set({ panelPinned: value }),
  resetState: () => set(initialState),
}))
