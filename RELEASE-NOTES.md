## CrossUsage 1.6.9

- Stabilized Claude and Codex quota polling on the remote probe server and desktop client so transient 429 rate limits or timeouts keep cached Weekly and Fable meters in place instead of clearing or reordering cards.
- Guarded remote-host batching and coalesced follow-up probes so remote clients never silently fall back to empty local credentials.
- Made compact Modern view tighter and more minimal by putting reset timers inline, reducing card padding and window size (`440x540` default), and removing stagger re-animation on refresh.
- Fixed Windows installer launch on battery-powered laptops via `AllowStartIfOnBatteries`.
