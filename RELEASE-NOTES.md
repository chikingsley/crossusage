## CrossUsage 1.6.2

- Added **Burning Fast** priority view, even-pace progress markers, exact projected run-out timestamps, current vs. target pace comparison, and **Use It or Lose It** alerts.
- Ported OpenUsage `0.7.16` to `0.8.1` provider updates (`antigravity-cli` / `antigravity` Argon Weekly + Linux OAuth fallback, `claude` retry/plan fixes, `gemini-4-argon` pricing).
- Added `crossusage-cli serve` HTTP cache server and desktop **Remote Probe Host** settings so Windows clients can mirror quotas over Tailscale/LAN from a host running active CLI sessions.
- Switched Windows updater feed and signed NSIS release pipeline to `chikingsley/crossusage`.
