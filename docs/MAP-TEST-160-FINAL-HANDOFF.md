# Test 160 final map comparison

The signed Test 160 package and the final handoff candidate were paired in
both installation orders on Android 15 for Muscat, Sapporo and the
antimeridian. The workflow reused the original seven-file ECMWF fixture
and required the same verified bytes, cycle (2026-12-29 06:00 UTC) and first
valid hour (13:00 UTC). The candidate's native package and static assets
match Test 160. It has the same test signing certificate.

The candidate retains certified rasters across the seam, starts the
initial viewport without waiting for the panning settle delay, and
reuses a prepared successor after a same-zoom pan only if all three
layers already cover the new viewport. Source endpoints and data
formats are unchanged. TypeScript and 50 focused tests passed.

[Android 15 workflow](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52537120651)
[Candidate source](https://github.com/alrasby/myweather/tree/fix/test160-final-handoff)

## Results

Values are Test 160 → candidate. Durations are seconds. Gap counts
are diagnostic samples lacking full spatial or retained coverage.

| Site | First installed | Positioned first | Engine first complete | Longest observed stop | Gap samples |
| --- | --- | ---: | ---: | ---: | ---: |
| Muscat | Test 160 | 7.921 → 7.716 | 10.597 → 11.180 | 20.733 → 18.994 | 0 → 0 |
| Muscat | Candidate | 8.229 → 9.265 | 11.254 → 12.760 | 25.785 → 17.917 | 0 → 0 |
| Sapporo | Test 160 | 5.640 → 5.931 | 9.372 → 9.793 | 17.981 → 23.577 | 0 → 1 |
| Sapporo | Candidate | 5.646 → 6.741 | 9.302 → 9.055 | 17.010 → 26.042 | 1 → 1 |
| Antimeridian | Test 160 | 13.933 → 14.930 | 20.802 → 19.373 | 24.461 → 35.865 | 0 → 0 |
| Antimeridian | Candidate | 12.804 → 11.475 | 20.944 → 18.286 | 23.991 → 40.283 | 0 → 22 |

The Android jobs completed successfully. The candidate failed the
performance gate. Muscat pauses improved in both orders, but its first
complete frame from engine startup slowed in both. Sapporo pauses
regressed in both orders. The antimeridian's first engine frame improved,
but longest pauses increased and one order regressed on coverage.

The candidate source remains available on its GitHub branch. This
document preserves the final comparison on main. Test 160 remains the
accepted build. The uploaded candidate is a signed QA artifact.

[Signed APK in MyWeather](https://drive.google.com/file/d/1MgbyngP4mjcP6ZvHN7-xnGY_BecfuWB9/view?usp=drivesdk)
