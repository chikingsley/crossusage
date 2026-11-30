## CrossUsage 1.6.5

- Removed glowing title shadows, cursor spotlights, floating cards, and background FX while keeping gentle status-dot breathing.
- Replaced abbreviated pace unit suffixes with plain-English tooltip phrasing (`Burning X% per day/hour (safe pace: Y% per day/hour)`) and extracted shared rate-formatting logic.
- Resolved all Rust Clippy and Windows/Linux compiler warnings and added strict `tsc --noUnusedLocals --noUnusedParameters` + `cargo clippy -- -D warnings` gates to `scripts/release-windows.sh`.
