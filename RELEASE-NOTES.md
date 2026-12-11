## CrossUsage 1.6.13

- Fixed Modern UI progress bars in `"left"` display mode so bars render as draining fuel gauges (`% left`) matching the even-pace white tick (`% time left`), while `"used"` mode continues to fill left-to-right alongside `% elapsed`.
- Applied green / yellow / red pace colors consistently across all paced quota meters (including Antigravity, where fixed brand blue previously masked pace status) and rendered untouched `100% left` full tanks in green with visible pace ticks.
- Added hover pace tooltips on progress bars showing what the white tick represents, ahead/behind delta vs. even pace, projected reset level or run-out ETA, and current vs. safe burn rate.
