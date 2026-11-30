export function pickTrayProviderId(args: {
  enabledPluginIds: string[]
  activeProviderId: string | null
  trayFocusProviderId: string | null
  lastTrayProviderId: string | null
  firstPinnedProviderId: string | null
}): string | null {
  const enabled = args.enabledPluginIds
  const isEnabled = (id: string | null | undefined): id is string =>
    typeof id === "string" && enabled.includes(id)

  if (isEnabled(args.trayFocusProviderId)) {
    return args.trayFocusProviderId
  }
  if (isEnabled(args.activeProviderId)) return args.activeProviderId
  if (isEnabled(args.lastTrayProviderId)) return args.lastTrayProviderId
  if (isEnabled(args.firstPinnedProviderId)) {
    return args.firstPinnedProviderId
  }
  return enabled[0] ?? null
}
