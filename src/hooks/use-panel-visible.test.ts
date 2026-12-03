import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useAppUiStore } from "@/stores/app-ui-store"

const state = vi.hoisted(() => ({
  isTauri: false,
  invoke: vi.fn(async () => true),
  handler: null as null | ((event: { payload: boolean }) => void),
  unlisten: vi.fn(),
}))

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => state.isTauri,
  invoke: state.invoke,
}))

vi.mock("@tauri-apps/api/event", () => ({
  listen: vi.fn(async (name: string, cb: (event: { payload: boolean }) => void) => {
    if (name === "panel:visibility") {
      state.handler = cb
    }
    return state.unlisten
  }),
}))

import { usePanelVisibilitySync } from "./use-panel-visible"

describe("usePanelVisibilitySync", () => {
  beforeEach(() => {
    state.isTauri = false
    state.invoke.mockReset()
    state.invoke.mockResolvedValue(true)
    state.handler = null
    state.unlisten.mockReset()
    useAppUiStore.getState().resetState()
    document.documentElement.classList.remove("panel-hidden")
  })

  afterEach(() => {
    useAppUiStore.getState().resetState()
    document.documentElement.classList.remove("panel-hidden")
  })

  it("toggles html.panel-hidden from panel:visibility events in Tauri", async () => {
    state.isTauri = true
    state.invoke.mockResolvedValue(false)

    renderHook(() => usePanelVisibilitySync())

    await waitFor(() => {
      expect(state.invoke).toHaveBeenCalledWith("is_panel_visible")
      expect(document.documentElement.classList.contains("panel-hidden")).toBe(true)
    })
    expect(useAppUiStore.getState().panelVisible).toBe(false)

    act(() => {
      state.handler?.({ payload: true })
    })
    expect(useAppUiStore.getState().panelVisible).toBe(true)
    expect(document.documentElement.classList.contains("panel-hidden")).toBe(false)

    act(() => {
      state.handler?.({ payload: false })
    })
    expect(useAppUiStore.getState().panelVisible).toBe(false)
    expect(document.documentElement.classList.contains("panel-hidden")).toBe(true)
  })
})
