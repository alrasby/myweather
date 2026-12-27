# Weather maps and Test 138

The Test 138 source is integrated here with the production application ID,
signing configuration and version counters. The Test APK, full recovery patch,
signing verification and Android 15 evidence are archived in the private QA
repository. This integration does not publish an Android release.

The Android comparison found that 138 improved first full coverage at the
dateline from 16.01 to 13.81 seconds and shortened the longest observed
animation gap from 22.33 to 20.09 seconds versus 137. Muscat's first coverage
improved from 8.56 to 7.25 seconds while its longest gap increased from
20.77 to 23.64 seconds. These are test runs, not performance guarantees.
The in-place 137 → 138 upgrade preserved settings and the bound widget.

## Product requirements distilled from the four comparators

| Reference | In Test 138 | Follow-up |
| --- | --- | --- |
| The Weather Network | Global model playback and a saved manual layer selection. | Pick a useful first layer from actual data availability and local weather only when there is no explicit selection. Keep that selection while browsing. Distinguish static imagery from dated observation frames. |
| The Weather Channel | The home outlook opens the rain/snow layer at the predicted hour. Android QA checked the exact timestamp. | Add the expected end window when consecutive source hours support it. Label model predictions even when their valid time has already elapsed. |
| UAE Weather | Existing point forecasts and global model coverage remain available. | Introduce a regional product only after confirming its source, coverage polygon, freshness, redistribution terms and availability. Show source and issue time. Keep global forecasts outside the coverage boundary. |
| ArabiaWeather | Existing satellite basemap and city forecasts. | Add time-stamped dust, fog or cloud-top products where licensed. Link an advisory to the matching layer and valid time when that layer is available. |

The playback strip currently labels the model forecast and indicates when the
layer has no time-stamped radar. An observation/forecast boundary on the same
timeline requires observed frames with source-issued timestamps and coverage.
Official warnings and time-series radar remain provider integrations.
