## CrossUsage 1.6.3

- Removed fake rounded corners on Windows/Linux native windows for flush edge-to-edge rendering.
- Fixed redundant base-account display names (`Codex (codex)`, `Antigravity CLI (antigravity-cli)`).
- Cleaned up Modern UI by removing Polls tab/background polling, cluttered top Insights banner, and Cost/Total Spend card.
- Filtered dead manifest-only metrics once live provider responses arrive and omitted blank placeholder rows.
- Tightened early multi-day **Burning Fast** warm-up guard (min 24h / 15% elapsed and at least 20% used) so fresh Monday weekly windows do not trigger premature warnings.
- Parallelized `crossusage-cli serve` refreshes and added `1 min` and `2 min` auto-update interval options.
