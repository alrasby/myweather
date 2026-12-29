# Test 160 weather coverage at the antimeridian

The experiment starts at the Test 160 delivery commit, `b68afd9`.
It excludes the previously tested raster worker cache. The fixed-input
comparison found 24 gap samples in one antimeridian candidate run and zero
in its paired Test 160 baseline. The opposite run order produced zero in
both. Stable model bytes rule out a difference in raw forecast input for
those pairs. They do not isolate the handoff by themselves.

## Failure path and experiment

Leaflet changes the horizontal world copy at the seam. A certified
canvas from the adjacent copy can represent the same geography even
when its tile X coordinate falls outside the capture rectangle in the
current copy. Test 160's capture originally ignored those canvases.
When an existing retained image covered only part of the new viewport,
its presence also blocked recapture. The release path could trust one
ready layer set during active movement before the next viewport had
settled.

The experiment projects only certified image tiles into equivalent
world copies, and replaces an incomplete capture only with one that
closes its coverage gap. It captures before a live frame loses readiness
or its zoom grids are replaced. A retained canvas remains available during
gestures and is retired once the settled camera has sufficiently opaque
coverage from complete, revealed cloud, rain and snow layers of the
current or next hour. A validated two-hour blend also qualifies. No
pixels are extrapolated outside the certified tile footprint, and the
initial map loading and weather endpoint selection are unchanged.

TypeScript validation and 50 focused tests passed. The Android QA APK
contains the rebuilt web assets in the exact Test 160 native package
and uses the same verified test certificate. It is a QA artifact.

The private workflow downloads the original fixture artifact from
run 52527098786 and verifies the same seven raw file SHA-256 digests,
model reference (2026-12-29 06:00 UTC) and first valid hour (13:00 UTC).
Both package orders are tested on the same Android 15 emulator per site.

## Android 15 results

[Fixed-input comparison](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52531685992).
Values are Test 160 → certified-handoff candidate, with durations in
seconds. All complete pairs checked the captured model schedule and
replayed the original OM data. Antimeridian gestures crossed the seam.

| Site | Order | Positioned first | Engine-to-first complete | Longest observed stop | Gap samples |
| --- | --- | ---: | ---: | ---: | ---: |
| Antimeridian | Test 160 first | 12.311 → 10.320 | 15.269 → 15.444 | 22.441 → 23.350 | 0 → 0 |
| Antimeridian | Candidate first | 10.183 → 11.429 | 13.415 → 13.455 | 48.074 → 21.611 | 25 → 0 |
| Sapporo | Test 160 first | 7.174 → 4.693 | 11.473 → 9.554 | 26.893 → 17.629 | 1 → 1 |
| Sapporo | Candidate first | 6.918 → 6.040 | 10.834 → 10.099 | 25.026 → 26.975 | 1 → 1 |
| Muscat | Test 160 first | 11.262 → 12.215 | 17.770 → 18.187 | 41.256 → 24.848 | 0 → 0 |

The initial reverse-order Muscat pair lost ADB while measuring Test 160;
the candidate-only trace has no paired comparison. The candidate had no
sampled seam gaps in either complete pair, including the pair where
Test 160 had 25. This is consistent with the retention fix, but two
pairs do not establish that all gaps are eliminated. The first frame
regressed in Muscat and in one positioned antimeridian run. The longest
Sapporo stop regressed in one order. The candidate stays out of main.

The 25 antimeridian gap samples on baseline coincided with 25 samples
reporting partial retained overlap. This identifies lost full viewport
coverage, rather than complete disappearance of every retained tile.

### Muscat rerun after ADB interruption

Both orders passed on Android 15 using the original artifact again.

| Order | Positioned first | Engine-to-first complete | Longest observed stop | Gap samples |
| --- | ---: | ---: | ---: | ---: |
| Test 160 first | 8.440 → 6.764 | 11.768 → 11.686 | 26.177 → 33.366 | 0 → 0 |
| Candidate first | 8.212 → 9.488 | 11.655 → 12.852 | 18.297 → 28.045 | 0 → 0 |

Muscat's rerun adds regressions in playback, and in first-frame timing
when the candidate ran first. The application branch remains unmerged.
