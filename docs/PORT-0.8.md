# OpenUsage v0.7.16 to v0.8.1-beta.3 Reconciliation

CrossUsage (`chikingsley/crossusage`) tracks upstream `barramee27/crossusage` (already ported through OpenUsage `v0.7.15`) and selectively ports high-value updates from `robinebers/openusage` (`v0.7.16` through `v0.8.1-beta.3`) while keeping CrossUsage's Linux/Windows native architecture, local credential discovery, local CLI log spend scanners, loopback HTTP API, and `crossusage-cli` TUI.

## Already Present in CrossUsage

- Codex plan names (`Pro 100`, `Pro 200`, `Pro 500`) and `$0.04/credit` dollar prefix (`#1452`)
- Codex daily/30-day usage breakdown via native Rust log scanner (`codex_usage_scanner.rs`)
- Claude `Max 20x` / `Max 5x`, `Rate Limit Resets`, and hourly `cedar_ember` reset-grants caching (`#1367`)
- OpenRouter workspace-scoped management key fallback (403 on `/credits` still returns `/key` metrics, `#1512`)
- OpenCode Go anchored monthly/weekly/5h windows (`opencode-go`)
- Reset time minutes display in clock mode (`src/lib/reset-tooltip.ts`, `#1618`)

## Ported in This Pass

- **Antigravity & Antigravity CLI (`plugins/antigravity`, `plugins/antigravity-cli`, `pricing_supplement.json`):**
  - Linux OAuth token file fallback (`~/.gemini/antigravity-cli/antigravity-oauth-token`, `~/.gemini/jetski-standalone-oauth-token`) when DBus/Secret Service keyring is unavailable, with write-back on refresh.
  - Separate `Argon Weekly` quota bucket parsing from `Gemini 4 Argon` (`#1395`), legacy Argon model exclusion, and `gemini-4-argon` pricing + alias rules.
- **Claude (`plugins/claude/plugin.js`):**
  - `Retry-After` backoff capped at 1 hour (`#1505`).
  - Transient 5xx / transport failures on `cedar_ember` reset-grants lookup no longer lock out for 1 hour (`#1664`).
  - `Ultra` plan passthrough (`#1499`) and `Enterprise` extra usage row titled `Spend` (`#1592`).
- **CLI Reset Formatting (`crates/crossusage-cli/src/reset_display.rs`):**
  - Multi-day resets include remaining hours (`resets in 4d 5h`).
- **Pace, Priority & Alerts (Step 4):**
  - Even-pace tick markers on Modern and Classic progress bars (`#1606`).
  - `Burning Fast` priority section (`#1594`, `#1671`), `Use It or Lose It` indicator and alert (`#1598`), alert reset-window dedupe (`#1660`), plus exact wall-clock run-out day/time and current vs. safe target pace.

## Intentionally Skipped from OpenUsage v0.8

- Removal of local credential auto-discovery, local log spend/token scanners, and the local HTTP API (`v0.8.0` breaking changes).
- Native Swift/SwiftUI, Sparkle updater, macOS Keychain UI, and CLIProxyAPI hub mirroring.
