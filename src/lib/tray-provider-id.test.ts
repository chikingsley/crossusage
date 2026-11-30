import { describe, expect, it } from "vitest"

import { pickTrayProviderId } from "@/lib/tray-provider-id"

const enabled = ["claude", "cursor", "codex"]

describe("pickTrayProviderId", () => {
  it("prioritizes tray focus provider when enabled", () => {
    expect(
      pickTrayProviderId({
        enabledPluginIds: enabled,
        activeProviderId: null,
        trayFocusProviderId: "claude",
        lastTrayProviderId: "codex",
        firstPinnedProviderId: "cursor",
      }),
    ).toBe("claude")
  })

  it("falls back to the active provider when tray focus is missing", () => {
    expect(
      pickTrayProviderId({
        enabledPluginIds: enabled,
        activeProviderId: "cursor",
        trayFocusProviderId: null,
        lastTrayProviderId: null,
        firstPinnedProviderId: null,
      }),
    ).toBe("cursor")
  })

  it("falls back to last viewed when active and tray focus are missing", () => {
    expect(
      pickTrayProviderId({
        enabledPluginIds: enabled,
        activeProviderId: null,
        trayFocusProviderId: null,
        lastTrayProviderId: "cursor",
        firstPinnedProviderId: "claude",
      }),
    ).toBe("cursor")
  })

  it("uses first pinned when nothing else is selected", () => {
    expect(
      pickTrayProviderId({
        enabledPluginIds: enabled,
        activeProviderId: null,
        trayFocusProviderId: null,
        lastTrayProviderId: null,
        firstPinnedProviderId: "cursor",
      }),
    ).toBe("cursor")
  })

  it("falls back to first enabled provider when nothing is focused or pinned", () => {
    expect(
      pickTrayProviderId({
        enabledPluginIds: enabled,
        activeProviderId: null,
        trayFocusProviderId: null,
        lastTrayProviderId: null,
        firstPinnedProviderId: null,
      }),
    ).toBe("claude")
  })
})
