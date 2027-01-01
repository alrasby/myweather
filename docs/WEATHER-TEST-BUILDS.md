# Weather Test build history and integration checkpoints

Production source main includes the Test 138 changes under commit
`4c1d3bbcb090`, with the production identity, signing configuration and
release counter preserved. Later Test build numbers are QA identifiers.
The private Android QA repository holds binary checksums, exact source
recovery patches, APKs where available, delivery status and test results.

| Build | Evidence and disposition |
| --- | --- |
| 132 | Original APK preserved. The QA repository records its checksum and reconstruction provenance. |
| 133 | Working-change investigation in the recovery record. No verified delivery is asserted here. |
| 134 | Recovered, built and installed on Android 15. Original Test signing compatibility was not established. |
| 135 | Signed under the replacement dedicated Test identity, verified in Android QA and delivered to MyWeather. |
| 136 | Monthly calendar and playback prioritization. Two valid paired regions with mixed timing results. Private QA. |
| 137 | Startup viewport and playback adjustments, with the outlook link and source indicators. Mixed timings. Private QA. |
| 138 | Exact dateline crop, validated outlook handoff and in-place upgrade. Delivered to MyWeather and integrated into main source. |
| 139 | Faster first frame, regressions in dateline and Sapporo motion. Delivered as Test only. |
| 140 | Restored 138 movement policy with a faster cold-start path. Better Sapporo motion, but no dateline improvement over 138. Private QA. |
| 141 | Candidate archived on private QA main. Early next-hour cloud reads completed on Android 15. Motion improved in Muscat, but the dateline and Sapporo regressions blocked delivery and integration. |
| 142 | Signed candidate archived on private QA main. Prepared the next three-layer raster after certification of the visible viewport. Motion improved in Muscat, but dateline and Sapporo regressions blocked Drive delivery and production source integration. |
| 143 | Directly retained certified viewport raster during zoom and seam transitions. Matched Android 15 coverage improved in all three regions. Signed Test build delivered to MyWeather and archived on private QA main. |

This record precedes candidate source integration. Keep model sources and
the production identity intact. Do not promote Test-only findings as
verified distribution behavior.


## Test 141 matched Android 15 comparison

| Location | First full viewport frame, 138 → 141 | Longest observed composition gap, 138 → 141 |
| --- | ---: | ---: |
| Dateline | 13.084 → 14.824 s | 23.219 → 28.025 s |
| Muscat | 8.957 → 8.419 s | 30.793 → 22.286 s |
| Sapporo | 6.887 → 5.973 s | 12.722 → 15.553 s |

At the dateline, both versions retained geographic coverage in all
sampled frames. Retained coverage can display a valid hour while the next
one is still being prepared. An early read of one variable does not
certify a whole frame and did not eliminate the wait in this trial.
Production source stays at the integrated 138 checkpoint.


## Test 142 matched Android 15 comparison

| Location | First full viewport frame, 138 → 142 | Longest observed composition gap, 138 → 142 |
| --- | ---: | ---: |
| Dateline | 10.366 → 7.894 s | 15.604 → 24.887 s |
| Muscat | 10.474 → 11.870 s | 47.832 → 30.227 s |
| Sapporo | 9.553 → 10.147 s | 24.644 → 33.349 s |

Sapporo used a fresh Android 15 run with the installation order reversed
after two failed 138 WebView diagnostic attempts. Each valid pair used the
same model run, valid hour and region settings. All three sites recorded
one fully prepared successor in 142. The dateline run recorded 17 samples
without either retained or spatial ECMWF coverage on 142 and zero on 138.
Production sources and the 138 integration remain unchanged.


## Test 143 matched Android 15 comparison

| Location | First full viewport frame, 138 → 143 | Longest observed composition gap, 138 → 143 | Samples missing complete coverage, 138 → 143 |
| --- | ---: | ---: | ---: |
| Dateline | 18.710 → 17.888 s | 47.986 → 25.824 s | 27 → 0 |
| Muscat | 8.802 → 7.638 s | 30.179 → 24.395 s | 11 → 0 |
| Sapporo | 7.756 → 7.981 s | 13.469 → 17.337 s | 22 → 0 |

Each pair used matching settings, model run and valid forecast hour.
Sapporo and the dateline used reversed install order after diagnostic and
forecast-hour problems in the initial attempts. The original 142 count of
17 uncovered dateline samples is historical evidence. These paired
results compare 138 with 143. Test 143 remained animated with gaps of
varying duration and retained coverage during every sampled transition.
Production app source remains the 138 integration.

## Test 144 source integration and Test 145 candidate

The 114 line already contained the 138 source integration at `4c1d3bb`.
This change brings that line to the archived Test 144 application source,
keeping the production application ID, build metadata and display labels.
Test 145 is the same integrated application source with the dedicated
Test identity and version code 145.

The 144 Android 15 runs showed better retention than 138 and a shorter
antimeridian pause. Sapporo still had a longer playback gap than 143,
and Muscat regressed versus 143 in the reversed-order run. These results
support preserving the work in source control. Production promotion
requires a separate decision and validation.
[Matched Android 15 evidence](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52081258575)

The owner confirmed Google Play serves version 1.0.0, build 100.
The checked-in production build identity is 114. Performance against
the Play-distributed build 100 has not been measured.

## Test 146 monthly outlook

The calendar dialog uses an 80 percent opaque surface in light and dark
themes, an in-app month picker, direct temperature and rain controls,
and distinct short-range and current-day styling. Forecast providers and
date ranges are unchanged. Test 146 uses the existing Test signing identity.

## Test 147 calendar and map controls

The map playback panel no longer reserves a visible row for radar availability.
Model provenance remains available to assistive technology, and loading and
held-frame messages remain tied to actual availability. The thicker legend and
higher-contrast values improve readability with the existing layer palettes.
The renderer already interpolates wind and temperature textures. This build
keeps its source grid and rendering resolution to avoid claiming finer data
or introducing a playback cost without a measured device comparison.

The monthly calendar separates date labels from reading tiles. Warm tiles
identify short-range forecasts, with a separate current-day marker. The
dialog keeps 80 percent background opacity and its localized controls.

## Test 148 heat and wind rendering

The thermal and wind layers use the same source grids, color stops and
request policies. The LUT samples texel centers and uses the layer's
opacity for both WebGL and Canvas. Wind defaults to 66 percent in WebGL,
up from 50 percent. Thermal opacity increased from 74 to 78 percent.
Wind trails stay geographically anchored through a pan, clear history
on a meaningful zoom change, and recycle offscreen particles. Particle
advection samples only the wind components and speed.

The signed 147 and 148 APKs ran sequentially on one Android 15 emulator
with a matched Muscat forecast fixture, WebGL2, zoom 5/6, 280 wind
particles and the same 480×1000 display at 213 dpi. Across 55 frame
intervals per layer, thermal p95 was 150.0 → 133.4 ms and wind p95 was
300.0 → 233.4 ms. Intervals over 34 ms were 51 → 52 for thermal and
55 → 55 for wind, within the predefined tolerance. After a 32 px pan,
wind retained 0 → 280 particles and 280 advanced in 148. The central
pixel's alpha increased 189 → 199 for heat and 128 → 168 for wind, on
an 8-bit scale. This is a renderer comparison under software graphics
using matched inputs, with no claim of absolute device frame rate or
higher-resolution meteorological data. Live network and physical-phone
performance remain unmeasured here. The upgrade from 147 preserved the
settings and widget. [Android 15 evidence](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52149008214)

## Restore the six widget families

The recovered source used the thirteen legacy design IDs as the public
gallery. The original Test 132 APK and archived WidgetStudio reference
identify six public entries: Classic, Weather now, Hourly forecast,
Weekly forecast, Weather details and Two cities.

The restored gallery uses that list and shares the title lookup with
customization. Existing widget IDs and appearance preferences still use
their original design keys. The adaptive designs use actual launcher
dimensions. Two cities use compact lines at narrow sizes and side-by-side
tiles at wider sizes, and show a placeholder for unavailable secondary
data. The classic renderer is retained.

## Test 149 adaptive widget resize

The six restored families use responsive content insets. Two cities
uses compact stacked lines at the narrowest width and wider tiles
with distinct secondary temperature ink. New Two cities widgets use
the wide Android provider, whose minimum resize width is 48dp.
Launcher cell sizes can vary by device. The classic renderer and
per-instance preference keys remain unchanged.

In the Android 15 check, the six families passed 48 framework layout and
reapply checks. The dual checks included 58, 122, 190 and 256dp widths,
a taller expansion and the return to compact width. The upgrade from
signed Test 148 retained two real bindings, Classic and Two cities,
their independent appearance settings, and the app's stored settings.
The resizing checks exercise Android RemoteViews and provider metadata
on an emulator. Samsung One UI gestures and device-specific grid sizing
were outside this run.

## Test 150 independent Qibla widget

A separate Android launcher widget uses the navy square and adaptive
wide treatments approved for Qibla. It shows the latest active city in
the weather payload and its cached temperature (including updates from
the existing temperature job). The fixed dial measures the great-circle
bearing from true north, with a north marker and a Kaaba glyph at the
bearing. Without coordinates it shows a placeholder. It performs no
background location or sensor collection. Tapping the widget opens the
in-app compass, where the foreground location and compass sensor are
used for true-north alignment when available.

The signed Test 149 → 150 upgrade, bearings for Muscat, London, New York
and Sydney, unavailable coordinates, the Kaaba marker, LTR and RTL
square/wide/compact layouts, and temperature placement passed on Android 15.
The launcher host delivered an actual widget tap and the opened dialog
responded to an injected true-north heading. Hardware calibration and
Samsung One UI were outside the emulator test.
[Android 15 evidence](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52218612772)

## Live Qibla widget candidate

The separate Qibla widget now has a Kaaba picker icon and a square layout
with the dial beside the large bearing and temperature below. The Live
action runs a user-visible Android location foreground service for up to
one minute. It derives true north with the phone location and magnetic
declination. The session stops on request, when the screen turns off,
or when its widget is removed. Without a usable reading the widget
indicates that location or sensor calibration is needed.

The private signed build 151 passed the Android 15 upgrade from 150,
the adaptive layouts, bearing and marker tests, and a real AppWidgetHost
tap that started the notified foreground service and stopped it.
A test angle verifies rotation relative to the phone. Physical sensor
calibration, One UI picker presentation, and the one-minute timeout were
not directly exercised.
[Android 15 evidence](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52223050508)

### Test 151 delivery verification

The launcher dial draws the in-app compass motifs in native RemoteViews:
two rings, four cardinal points, a red north pointer, and a broad gold
Qibla needle with an upright cuboid Kaaba. The dedicated picker icon
and temperature below the dial remain available.

The final signed APK passed the 150 → 151 upgrade, native bearing and
relative-heading drawing checks, and manual Stop. The Android 15
launcher-host test also kept the screen on during a second session and
verified timed service shutdown, removal of the active notification, and
the restored Live button on the same widget ID. Physical sensor
calibration and Samsung One UI picker rendering require a device test.
[Final Android 15 evidence](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52225715159)

## Qibla widget localization and individual settings candidate

The Android widget body uses the app language published independently
of weather downloads. The system launcher may still localize its own
picker label with its system language. The gallery includes Qibla as a
separate entry alongside the six weather families. Setup and the widget
gear open a shared per-instance editor for following or fixing the city,
showing temperature and Live, and choosing the glass color. The angle
is placed inside the bottom of the enlarged dial, freeing its side space.

The private Android 15 run checked the signed upgrade from 151,
Arabic/English labels, the angle and adaptive layouts, the independent
saved options and launching the settings from the actual widget gear.
Samsung One UI pinning and picker rendering were outside the test.
[Android 15 results](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52229807222)

### Test 153 Qibla settings hotfix

One UI reported an application crash when opening the installed Qibla widget
settings from its gear. The screenshot does not contain an exception trace.
The editor now uses the same AppCompat city-dialog approach as the weather
widget settings and applies the widget preview with the application context.
A failed preview inflation is logged and falls back to the Qibla icon while
the controls remain available. Existing per-widget preference keys are kept.

Test identity was verified against Test 152 before Android 15 interaction
testing. The private QA repository records the signed APK and runs the upgrade,
gear, picker, save and reopen checks. The Test number is assigned during
Android staging.

Android 15 QA passed the 152-to-153 in-place upgrade and Qibla gear,
city picker, save and reopen checks in Actions run 52235318610.
The Samsung One UI crash was not reproduced or verified on Samsung hardware.

### Test 155 Qibla compass and shared widget customization

Source checkpoints `cd502f1` and `6e51500` bring the Qibla alignment indicator
and the shared weather-widget customization screen into main. With a calibrated
true-north reading, the app and live widget indicate alignment within five
degrees. The compass card also shows the shortest turn to Qibla.

The editor uses the weather-widget glass controls and an inline city list.
The settings gear is shown by default and can be hidden per installed widget.
The in-app widget gallery can reopen each installed compass editor. The existing
provider, settings activity and preference keys are retained. Build 155 is a Test
staging version with the dedicated Test signing identity. Visual verification on
Samsung One UI is pending.

Test 155 was built from `c97fc60` with the staged version code, signed with
the dedicated Test key, and verified to match builds 153 and 154. Android 15
[QA](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52245291898)
passed the in-place upgrade from 153, Qibla layout and locale checks, and
saved appearance with the gear hidden on the installed widget.
The [delivered APK](https://drive.google.com/file/d/1dGOAFb0duVnJ1gbkwmoxMWgGChfF2zn8/view)
is in MyWeather and matches SHA-256
`894fe517ec8e84b799f9fe1f1630dc714a687e214a5988520cbc2be1fffce74c`.

### Test 156 widget glass and Qibla layout

The shared widget editor removes the five-color row. Saved legacy shades
still render. Tone and saturation now affect all glass presets, and the final
background layer receives the selected opacity independently of sheen.
Qibla displays the title and city on one line across the supported layouts.
The widget provider identities and preference keys are preserved.

Built from `ab46793` with staged Test version code 156 and the same signing
certificate as 155. The [Android 15 upgrade gate](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52256915596)
verified in-place upgrade from 155, retention of the Classic, Dual and Qibla
widget IDs and preferences, including a legacy Qibla tint, and Qibla rendering
and localization checks. Samsung One UI remains pending.
The [APK in MyWeather](https://drive.google.com/file/d/1CYX5nU4g0ikyzXtrQWOpRetpREPnq28a/view)
matches SHA-256 `e772849e9322117bfd66c2950aef91694d1a09771a52437309a39351bfe786d6`.

### Test 157 responsive widget layouts

The weather widget studio now fits content to the row height, available width,
and saved font scale. Current conditions use an inline glyph and temperature.
Tall forecasts reveal the date and extra values as space permits. Dual city
widgets preserve both readings in narrow stacks and wide side-by-side layouts.
Classic, classic forecast and Qibla use size-aware content insets. Widget
provider identities and saved customization keys are preserved.

Candidate built from `11e2e36` with staged Test version code 157. Its signing
identity matches Test 156. The Android 15 gate covers an in-place upgrade,
persisted preferences, Arabic and English layouts, and measured widget sizes.
[Android 15 QA](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52258431420)
passed the in-place upgrade from 156, preservation of Classic, Dual and Qibla
bindings and preferences, and measured layout checks in Arabic and English
from 85 × 65 dp to 310 × 240 dp. Samsung One UI interaction is pending.
Candidate SHA-256 `2e6786dec4fbe03bef5103f84d6eabe15959db88ab1b14db1559baa92bc740b5`.
The [signed APK in MyWeather](https://drive.google.com/file/d/1mm44FLsItHzqK4VNQKOD4nc9WuCHQm64/view)
was verified against the candidate SHA-256 above.

The [Dual City resize follow-up](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52261793613)
used the delivered Test 157 APK and a bound Android 15 AppWidgetHost. It resized
the same widget at 85 dp wide through heights 65, 104, 154, 205, 154, 104
and 65 dp in Arabic and English. Each step checked Muscat and Salalah, both
temperatures, non-overlapping element bounds, the same widget ID, and identical
saved appearance. The workflow retains screenshots for each step. These are
host resize approximations of 1 × 1 through 1 × 4. Samsung One UI launcher
gestures remain unverified on physical hardware.

### Test 158 Qibla distance and widget editor theme

Built from `dac35b8` with staged Test version code 158. Restore the inline
Qibla distance label without “حوالي” or “About”. The widget editor uses themed
back and apply controls, a themed secondary city selector with its saved
selection and an explicit clear choice, and a matching discard confirmation.
The shared editor changes cover all widget families, including Qibla.

The [Android 15 gate](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52267160850)
passed the signed upgrade from 157 and checked the Arabic city picker,
cancel, discard and save flows with widget appearance preservation. It
retains screenshots of both dialogs. Samsung One UI visual acceptance
remains pending.
The [signed APK in MyWeather](https://drive.google.com/file/d/144wO2WhsUxhQqdZW65pn-eQ1cwhdVSsT/view)
matches SHA-256 `c57ec5d71a8d3c91a5dbd7331d0448a7d7a64d551e4d48962c194dda407d5da6`.

### Test 159 hosted GeoNames city search

Android Test mode loads `project/.env.android-test` and uses
`https://taqsi.nabdhserv.net/api` through the existing GeoNames client.
Build the web assets with `vite build --config vite.android.config.ts --mode android-test`
after the existing shoreline prebuild, then run Capacitor sync. Stage version
159 with the Test application ID and established Test certificate.
The default Android build mode retains its existing provider configuration.

The local city index and Open-Meteo lookups remain in the existing progressive
search pipeline. Hosting scope is limited to `/health` and `/api`. cPanel's
NGINX cache was cleared to remove a stale /health redirect. The GeoNames
worker binds only to 127.0.0.1:8877, with a per-minute cron launch guarded by
a lock. Public HTTPS returned readiness directly on /health and returned
Muscat from GeoNames.

[Android 15 QA](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52323950313)
passed in-place upgrade from 158 with widget settings preserved. The running
APK displayed Aomori from the live GeoNames service, Inverness from live
Open-Meteo with an injected GeoNames 503, and Muscat from bundled data
with both providers returning injected 503 responses.
Verified APK SHA-256 `6eefbd279fc53aea01ee293e67c739927181f9942f2f31f11b4d31528802b972`.
The [signed APK in MyWeather](https://drive.google.com/file/d/1Q7hS5EyzVEh6SW552cwkpUW1bN9RRDPJ/view)
was verified against the SHA-256 above.

### Test 160 hosted EOT20 tides

Android Test and Play candidate builds prefer
`https://taqsi.nabdhserv.net/v1/tides` and retry the existing Railway EOT20
gateway if the primary request fails or the response fails validation.
The existing station and Marine fallback paths still follow EOT20.
EOT20 values are atlas-relative astronomical estimates without local gauge
validation.

The cPanel service listens on 127.0.0.1:8878 and is proxied over HTTPS.
Its lock-guarded cron job checks every minute and restored the service
after the test process was stopped. The server itself was not rebooted.
Public readiness at `/v1/tide-healthz` returned HTTP 200. The app contract
accepted 577 five-minute values per 48-hour request at offshore points
near Muscat, Lisbon, Tokyo, Fiji and Honolulu. A simulated primary 503
returned the full forecast through the live Railway endpoint.

Built from `10e03b2` with staged Test version code 160 and the established
Test 159 signing certificate. [Android 15 QA](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52445871525)
passed the in-place upgrade with Classic, Dual and Qibla widget settings
preserved. The exact APK displayed the Muscat EOT20 curve with Railway blocked,
then displayed it again after a cold start with the primary connection rejected
by the emulator firewall. The evidence contains both screenshots and counters.

[Signed Test 160 APK in MyWeather](https://drive.google.com/file/d/1TPsTsGucjHKHAF-fk9Oc60PK_FwbVfaw/view)
matches the tested SHA-256
`796d68f38d2889736d1b8b25b880d985706ca465bdcf91ac706d69a230a849a9`.

### Test 161 baseline delivery

Test 161 was built from `main` at `ffa67f8`, whose application tree
matches the verified Test 160 source. The hosted city search and hosted
EOT20 tide gateway with existing fallbacks are included. The final
experimental map changes remain on `fix/test160-final-handoff`.

The staged Android Test build sets code 161 and uses the existing
`net.nabdhserv.myweather.test` package and version name 1.0.0.
Gradle assembled the APK and the APK identity gate verified its Android
15 signing certificate against the delivered 160 APK and confirmed the
160 → 161 version increase. No new emulator upgrade run was performed.

[Signed Test 161 APK in MyWeather](https://drive.google.com/file/d/1KicWjEiSHHCK-yZBh52Xw7nj5vz3k0sQ/view?usp=drivesdk)
has SHA-256
`9bc05edf72d73e76b7bf8d248a33510a595c226c2e5265bf7a51ad177427a8c6`.

### Test 162 widget gallery and compact layouts

Test 162 contains the gallery and widget editor changes in `a9fb60d`.
The verified test package advances code 161 to 162 and keeps the same
package and signing certificate.

[Android 15 QA](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/52546201943)
verified an in-place upgrade preserving installed Classic, Two cities
and Qibla widget IDs and settings. In Arabic and English the gallery
displayed all six weather families plus Qibla, placed the Back control
on the correct side, and opened the installed Qibla settings. The
Android widget host exercised the Two cities widget at 85 × 65, 104,
154 and 205 dp and back down in each language. Both city names and
temperatures remained visible with no overlap and unchanged settings.
The run used the Android emulator and a test widget host.

The exact tested APK has SHA-256
`26d96edd127fa88678cd09e8dc1d06a0bd792a42b72663ea83331c903782cbbf`.

[Signed Test 162 APK in MyWeather](https://drive.google.com/file/d/1CnRp6Y_3nbv4cucS1fUuMlO-MPZ3qd42/view?usp=drivesdk)

### Stable Google Play 1.0.1, build 163

The stable source is tagged `v1.0.1` at `ad96b21` on the history of
`main`. It includes the verified gallery, compact widgets, city search,
and tide gateway improvements. The separately evaluated map experiments
remain on their QA branches.

[Signed Play bundle, tester APK, and SHA-256 manifest](https://github.com/alrasby/myweather/actions/runs/52664694878/artifacts/18206182081)
were built for `net.nabdhserv.myweather`, version 1.0.1, code 163, target
API 36. The workflow checked the established Play upload certificate,
release manifest and R8 mapping. The signed APK passed the Android 15
and 16 widget checks and the in-place upgrade from build 100 on Android
14, including the stored temperature preference and EOT20 rendering.
Only the build and verification ran. No Play Console submission ran.

The separate Android CI workflow still stops at an inherited build-101
source assertion. Six legacy home/hero assertions also reproduced on
the Test 162 source before these release changes.

### Test 164 global locality and temperature refresh

Source commit `4c1ba72` on `test/164-global-location-refresh`. Test 164 uses
the established Test certificate and package `net.nabdhserv.myweather.test`.
Android 15 passed the in-place upgrade from Test 162 with settings and widgets
preserved. Sixteen focused location tests, TypeScript, and three Android JVM
tests passed. Global cases used mocked responses. Real-device GPS update
latency remains unmeasured.

[Android 15 upgrade evidence](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/53095153179)
and [signed APK in MyWeather](https://drive.google.com/file/d/19bnp1-slIeJMTmXReoTYlKB1dIL97roY/view).
Drive confirmed SHA-256
`c09b268afc51d6d5e4f85f919876f7f6f555679178b7d380312f6c879d4cd747`.

#### Test 162 versus Test 164 — controlled WebView asset comparison

The signed APKs' original web assets ran sequentially in the same Chromium
browser with fresh storage, the same 393 × 852 viewport, and identical mocked
GPS and provider responses. The coarse and fine fixes were scheduled at 80
and 850 ms, the forecast at 280 ms per request, and air and marine at 1,400
ms per request. Two passes covered all four locations below. The table uses
the instrumented pass, which timed the selected point's temperature update
indicator and the rendered place name from the location button press.

| Fixture | 162 region / confirmed temperature (ms) | 164 locality / confirmed temperature (ms) |
| --- | ---: | ---: |
| Sapporo, Japan | 758 / 2637 | 1629 / 1416 |
| Savusavu, Fiji | 833 / 2625 | 1553 / 1385 |
| Adak, Alaska | 1987 / 3042 | 1691 / 1515 |
| Machupicchu Pueblo, Peru | 727 / 2633 | 1483 / 1341 |

Test 162 ended on the administrative region in four of four cases and
displayed a provisional temperature in each case. Three differed from
the eventual fixture temperature. Test 164 showed the locality and
displayed no provisional GPS temperature in all four cases. Median time
to the confirmed temperature was 2635 ms in 162 and 1400.5 ms in 164.
The Android 15 upgrade run verifies installation and persistence. This
comparison does not measure native GPS or live-network latency on a phone.

The Test 162 gallery source, `a9fb60d`, is already in the Test 164 source
history. The gallery follow-up gives previews a consistent inset and centers
the Qibla preview in a full-width surface using its own appearance options.
Android Java compilation and JVM unit tests passed. Visual validation on a
phone is pending. The gallery follow-up and Test 164 remain on the test branch
pending the requested physical-device comparison before merging to main.

### Test 165 gallery preview follow-up

Source `1262e9c`. Test 165 contains the gallery spacing and Qibla preview
follow-up with the same web payload as Test 164. The existing Test certificate
and package were verified. The Android 15 run passed the upgrade from 164,
widget and settings persistence, and the Arabic and English gallery checks.

[Android 15 evidence](https://github.com/alrasby/taqsi-android-weather-qa/actions/runs/53104701484)
and [signed APK in MyWeather](https://drive.google.com/file/d/1Xdz_owRPmI5y8TxS-YfYhemxn3CdCD3q/view).
Drive verified SHA-256
`771d44f0fcefabcac5aeea070ed08936613c0aabd2f844c70685d932ecd3b9c3`.

#### Test 162 versus Test 165 — matched browser replay

The signed APKs' extracted web assets ran in the same Chromium browser,
with fresh storage, the same viewport, and the GPS and provider fixtures
specified for the earlier Test 164 comparison. Timing starts at the
location button press. Confirmed temperature is identified by the update
indicator. These measurements are from the browser replay.

| Fixture | Test 162 confirmed temperature (ms) | Test 165 confirmed temperature (ms) | Test 165 locality (ms) |
| --- | ---: | ---: | ---: |
| Sapporo | 2834 | 1300 | 1374 |
| Savusavu | 2720 | 1245 | 1322 |
| Adak | 2599 | 1341 | 1427 |
| Machupicchu Pueblo | 2610 | 1272 | 1373 |
| Median | 2665 | 1286 | 1373.5 |

Test 162 resolved only the region in these four cases and rendered a
provisional temperature in all four. Three of those values differed from
the confirmed temperature. Test 165 rendered all four locality labels and
zero provisional temperatures in this replay. The separate Android 15
run checked all six weather families and Qibla, Back placement, and the
installed Qibla editor in Arabic and English. It also verified the
two-city widget's size transitions and settings persistence.

The owner approved proceeding without a physical phone. Integration is
based on the paired browser replay and Android 15 emulator evidence.
Physical-device GPS latency, live-network timing and gallery appearance
on the owner's phone remain unmeasured.

### Stable Google Play candidate 1.0.2, build 166

Built from main at `d1e7d6b7945f03c5b9daab412f2476c79f02b48b` with Test 165
location, refresh and gallery fixes. Package `net.nabdhserv.myweather`,
target API 36. The AAB and sideload APK both match the official build 163
upload certificate, SHA-256
`3beb5ef19402c3411be1ad094a9f51fea80d3a35e5b92971b47f5f84169a0e91`.

Android 14 verified the in-place upgrade from the signed build 163 APK and
retention of the Fahrenheit preference. Android 15 verified the same
widget ID and stored appearance and rendered the forecast widget after
the upgrade. Android 16 verified a clean install and widget rendering.
The first widget check expected a clock in the forecast layout. The
corrected audit verifies the persisted clock option and independently
checks the forecast rendering.

[Signed build and audit](https://github.com/alrasby/myweather/actions/runs/53107781118).
Both files were verified by SHA-256 after upload to MyWeather on Drive.

- [Google Play AAB](https://drive.google.com/file/d/1J-6CyElWSasuKaoGoyGVmofrJgPJ9_ag/view), `7826b0941e5c2d5184bbc6330992b55dec4370b1b1235b0fa7b4b4ead8a9276a`.
- [Sideload APK](https://drive.google.com/file/d/1lMb6Uq0MGIkGmpYQ9kJm7HrZYbRIm-JR/view), `3c7ccd2ab390c14aebc9b0aa733d65bade47bfb8c655f1204a533c8c9403a926`.

No Play Console submission ran.
