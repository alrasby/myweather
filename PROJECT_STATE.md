# Project state — 2026-12-03

## Test 164 — global GPS locality and forecast refresh

The global resolver ranks named neighborhoods, villages and settlements above
administrative areas. GPS weather keeps device coordinates and waits briefly
for a more accurate fix before publishing a coarse fix. Refreshing a saved city
keeps it selected. GPS points display network or cached forecasts, and validated
Open-Meteo temperature and forecasts can render while supplementary requests
are pending. Map point forecasts start alongside reverse lookup.

Sixteen targeted tests passed, including global fixtures across scripts and
both sides of the date line, plus TypeScript validation. The production Android
version remains unchanged in source. The Test package is staged separately.

## Test 160 delivery (2026-12-29)

Hosted EOT20 routing and Railway fallback are on main. Signed Android Test
160 passed Android 15 upgrade and network-isolated failover. Drive checksum
and test evidence are recorded in [the test-build ledger](docs/WEATHER-TEST-BUILDS.md#test-160-hosted-eot20-tides).

## NREE phase 3 — proposed tooling checkpoint (2026-12-22)

Review-only proposal from main `95a76904a2c9512a8b663b9f81878754bdcc030c`: add offline measurement script, its tests, exact-attempt evidence and policy; see [NREE phase 3](.github/NREE-phase3.md). Exact attempt-1 Jobs API main Android CI: 215s. This is a post-merge baseline, not a matched saving estimate. Maven 429 recovery is allowed only for the documented dependency resolution condition; no retry inference from this success. Local tooling: 20 tests passed, included records validated. No app/source release, workflow or signature changes; no new build. Next: naturally occurring matched runs and owner review before merge. Existing product acceptance status below is unchanged.


Verified application release: 1.0.0 / build96, net.nabdhserv.myweather.
Product changes merged in PR134 (security/resource audit) and PR135 (EOT20);
application code since66c954 is unchanged. Tested release revision:
3dd13258f5c0c5f4d4092a74b09cc9e8727d43d2.

Android CI47170185248 and signed release/device run47170185120 PASSED.
Exact signed APK installed/updated94->96 on Android14/API34 x86_64 emulator;
UID/Fahrenheit preference retained;6 real Home/Map/Settings/background cycles
per version, offline, permission grant/revoke, rotation and process relaunch.
Visible live EOT20 forecast verified; settled temperature map verified in94/96.
No FATAL/ANR in captured log. Earlier substring navigation selectors and fixed
out-of-bounds swipe coordinates were corrected; superseded navigation claims
must not be used. Screenshot after1second was too early to judge map loading.

Main-process-only PSS MiB (6samples):94 min105.15/median108.42/max123.97;
96 min97.13/median98.28/max135.18;96 first135.18,last98.51.
Activities/WebViews:94=2/2,96=1/1. These are not heap leak proof, whole-WebView
memory or battery/endurance measurements. Fresh short top samples0%, not a
continuous workload profile. npm advisories0; OSV21 explicit coordinates0.

APK SHA25684bfdba7a8a526313e300ba7dc4b3a2271d014669d8f6a73ac7c0da8cf3ede46.
AAB SHA256d53b1e2d69f6d974e4ca95757c197a09f8f8b31e1676866a9f19ee5615353789.
Existing signer3beb5ef19402c3411be1ad094a9f51fea80d3a35e5b92971b47f5f84169a0e91.
Package/version/storage/icon identity retained. No automatic Play upload.

Acceptance INCOMPLETE: city geocoder live hardening deployment still failed;
need correct Build Logs (separate project from the working tide service).
Physical-device battery/endurance, full CPU/network/renderer profiling, heap
verification, actual Play-signed update and hardware compass/widget/car checks
not completed. Privacy page could not be fetched from this environment (proxy
upstream503); tide hosting metrics/volume config inaccessible to connector.
EOT20 is uncalibrated atlas-MSL, not navigation-grade; keep source/fallbacks.
Final APK/AAB, Arabic report and evidence bundle prepared for delivery.

Owner-approved next-release roadmap (2026-12-03): AFTER Google Play approves
current app, implement AI daily summary + Ask Taqsi first, then activity-time
ranking and map/tide explanations. Arabic/English, grounded data/source/time,
optional bounded inference and privacy/performance gates. Runtime/provider,
pricing and next version number remain undecided. No AI implementation in96.
See docs/ROADMAP.md; this documentation approval does not close audit blockers.

## Follow-up — 2026-12-04

At main 712c03cf6d08a011708bfd4795d7c652b6b9f326, local TypeScript
checking passed, release source checks passed (82 tests), and the geocoder
suite passed (11 tests). These checks did not rerun the signed Android audit.

City Search production returned HTTP 200 for /health and for Muscat searches
in Arabic and English. Railway lists ff9e281f075f361a3c10ee889d57b3b513aa768c
as the last successful deployment. The latest failure
30866f4b-9a99-40fb-988f-da97b0bd67f2 occurred at BUILD_IMAGE. Its snapshot
reported Railpack, while current service configuration reports Dockerfile
with root /services/geocoder, /health and the existing /data mount. Railway
provided no diagnosis and RailQL is unavailable on this account. The build
logs are still needed to establish the cause and verify deployment of the
hardening from 3324fb5. No production settings or deployments were changed.

The app-linked privacy URL returned HTTP 503 from this workspace again.
Google Play review status and physical-device acceptance remain unverified.

### City Search production deployment verified

Railway redeployment 80facf15-9f2a-43c7-817d-0156a9abb2ac reached SUCCESS.
Deployed revision d449104aa6e0b548e347bc1c038f4ed9651792ce matches both the
hardening revision 3324fb5 and the checked application HEAD under
services/geocoder. Production /health returned HTTP 200, ready, 171940
cities and no error. Live search returned GeoNames 287286 for both Arabic
and English Muscat and 11054689 for الكامل والوافي. All 11 service tests
passed from services/geocoder. The prior build failure's exact cause is
unknown. The retry used the existing service configuration. The privacy
page again returned 503 from this workspace.

### Build 96 acceptance follow-up

Downloaded both original GitHub Actions artifacts (15757862588, 15756654798)
and checked ZIP integrity. APK and AAB SHA256 matched the release record.
Audit result.json confirms emulator upgrade 94 -> 96 with Fahrenheit preserved
and live EOT20. Its physical battery and heap verification flags are false.
Locally, TypeScript and all 605 Android CI Node tests passed after generating
the pinned shoreline asset with the workspace proxy. The broader npm test
script reported 17 failures among 299 script tests in web-template tooling.
The independent application/auth test set passed all 59 tests (also in the
605). The canonical live geocoder smoke passed 12 search cases, p95 718 ms
across 20 samples from this workspace.

Public Play listing returned 404 from this workspace, which cannot establish
review status. No authenticated Play Console review status was available.
The privacy URL returned 503 with an upstream connection timeout. Physical
Android hardware was unavailable for device-only acceptance.

### Google Play review status

The owner confirmed on 2026-12-04 that the current app is still under review
in Google Play Console. Approval remains pending. Continue current-release
acceptance work during review. The approved AI roadmap starts after approval.

### Rain and snow latency diagnostic

Chromium mobile viewport near Muscat, local Android web bundle with the
previous 429 cooldown patch. ECMWF metadata ready in 642 ms. First snow
tile took 7.5 s from its layer start. At 11.6 s after selecting the layer,
snow coverage was 4/4 and rain/cloud coverage 0/4 each. At 27 s coverage
was still 0/4 for rain/cloud. By 42.1 s ECMWF reported tile readiness
timeout; no complete frame or displayed model time was recorded.
Live ECMWF storage range responses continued to 39.9 s from selection.
The legacy renderer clock combines fetch, decode and paint; this run
cannot isolate those durations. No layer or fetching code changed in this
diagnostic pass and no APK was published.

### Build 96 comparison for ECMWF scheduling

Baseline used web assets extracted from the verified signed Build 96 APK
(SHA256 84bfdba7a8a526313e300ba7dc4b3a2271d014669d8f6a73ac7c0da8cf3ede46).
Chromium, fresh mobile context (412x850), Muscat, selected Rain & snow,
requested 17:00 UTC from the 06:00 UTC ECMWF run on 2026-12-04. Captured
browser network and existing app diagnostics through 42.7 s. All 38
ECMWF model-file requests targeted the requested 17:00 UTC hour. No
speculative hour competed in this reproduction. Metadata took 671 ms,
first snow tile 8.1 s from layer start; at 12.0 and 27.4 s coverage was
cloud/rain/snow 0/4, 0/4, 4/4. Range responses continued through 40.1 s;
readiness timed out without a displayed model hour. The prior local
cooldown build similarly timed out despite fewer Open-Meteo requests
(25 versus 185 in this paired observation, live-service conditions vary).

TypeScript and 67 targeted frame scheduling, timeline, render-generation,
tile-reveal, range-sharing, native queue and rain-render/indicator tests
passed on the local tree. No further weather source or rendering changes:
the tested cold-start delay is not explained by next-hour work. Chromium
used the legacy raster path and cannot separate decode/paint or certify
native WebView transport, gesture visual parity, or device performance.

### ECMWF range-read candidate

The legacy browser trace showed adjacent 64 KiB ranges from the same
pinned model file. The candidate uses the reader's existing LRU with
256 KiB blocks and 32 entries, keeping its 8 MiB payload budget.
No change to model URL, renderer, palettes, forecast hour, tile coverage
checks or fallback rules. The existing file-reader 0.0.21 is now declared
directly and remains deduplicated with weather-map-layer's copy.

Fresh Chromium mobile contexts, Muscat, same ECMWF run (2026-12-04 06:00
UTC) and 17:00 UTC valid hour. In the signed Build 96 web baseline and
the local 64 KiB control, first complete frame exceeded the approximately
42 s observation and ended in readiness timeout (37 and 38 range GETs).
Two 256 KiB runs completed the first certified frame in 20.232 s and
30.402 s from model attachment (12 and 19 range GETs before gestures).
All layers had 4/4 tiles with displayed/model hour matching. A sampled
256 KiB HTTP range matched the concatenation of four adjacent upstream
64 KiB reads byte-for-byte. Fewer requests do not imply fewer transferred
bytes. Live network conditions vary.

TypeScript, 82 release checks and 67 targeted spatial checks passed.
Android-config web bundle built. These results are Chromium legacy
renderer evidence; the native WebView/worker, physical-device performance,
and visual parity still require verification. No signed APK published.
In the second candidate run, a small horizontal pan restored 6/6
certified tiles for each layer at the same valid hour. One timeline
keyboard step did not cross an hour boundary, so this run gives no
cross-hour gesture result. Pinch zoom was not exercised.

### ECMWF candidate interaction verification — 2026-12-05

Re-ran the 256 KiB Android-config web bundle in a fresh Chromium mobile
viewport (412x850), using live data near Muscat. The acceptance probe
required requested and displayed model times to match, positive coverage
for all three variables, and zero hidden/staged tiles.

- Initial layer at 01:00 UTC passed at 29.260 s into polling, 4/4 tiles
  per layer.
- Moved the timeline two hours by setting the real slider. At 03:00 UTC,
  complete coverage (4/4 per layer) and matching hour passed at 16.755 s
  into polling.
- Pressed the map zoom-in button; at the post-settle check, current
  coverage was 6/6 per layer, zero hidden/staged, at the same 03:00 hour.
  The 1.3 s wait before polling means this is a settled coverage check,
  not a zoom latency benchmark.

TypeScript and all 82 release checks passed again. The candidate source
was unchanged for this acceptance run. Physical Android, native transport,
and side-by-side pixel parity still require verification. No APK published.

### ECMWF block-size comparison and raster parity — 2026-12-05

Compared 256 KiB/32 entries against 512 KiB/16 entries (8 MiB in both)
in fresh Chromium mobile contexts near Muscat, same pinned 18:00 UTC
run from Dec 4 and Dec 5 03:00 UTC valid hour. In two sequential pairs,
256 KiB reached certified coverage in 19.053 and 18.784 s; 512 KiB in
14.198 and 19.131 s. These are elapsed times from start of diagnostic
polling, and live network conditions vary. The 256 KiB runs received 11
ranges / 2.75 MiB each. The 512 KiB runs received 8 / 4 MiB and
11 / 5.5 MiB. A third 512 KiB run reached 03:00 UTC in 18.334 s,
then 05:00 UTC in 13.638 s after moving the slider. At settled zoom,
each of the three source layers covered 6/6 tiles at 05:00 UTC.

All 12 completed cloud/rain/snow canvas PNG hashes matched across the
two block sizes in the pixel comparison, matched by pane, layer and
tile position. An independent 512 KiB source range also matched two
adjacent 256 KiB ranges byte-for-byte. TypeScript, the web bundle build,
82 release checks and 35 targeted tests passed for the experiment.

Retained 256 KiB in the local candidate. Doubling the block size did
not consistently improve readiness and used 45% to 100% more source
bytes in the paired runs. No APK released. These tests do not cover
native WebView throughput, touch gestures on a physical phone, or
startup under ten seconds.

### Isolated ready-tile gateway — 2026-12-05

Reused the existing loopback pilot, with the 256 KiB / 8 MiB OM block
cache applied to the server-side renderer only. All 33 gateway and
pilot client tests passed. The original local live global suite failed
on the first z3 Arabian cloud tile (HTTP 503). With the cache candidate,
the live suite passed 12 source PNGs including that z3 sample (28.5 s
cold), the three Arabian z7 variables, next-hour Arabian rain, London,
70N and Atlantic/dateline seams. The cloud seams passed the existing
alpha-wall checks. Pinned run 20261204T1800Z, valid 21:00 and 22:00 UTC.
Loopback cached Arabian cloud request took 5 ms.

NYC z8, same run and 21:00 UTC: all three cold PNGs rendered successfully
before and after the server-side change and matched byte-for-byte.
Cold generation times cloud/rain/snow in seconds: 12.64/4.27/5.24
before, 7.56/2.14/2.08 after. The strengthened smoke check fetched all
three cached PNGs in parallel in 15 ms loopback and verified exact bytes.
These are individual regional samples, not a worldwide viewport or
public-network benchmark. No live hosting, app rollout or APK. Visual
transition and native performance acceptance remain open.

### Widget and temperature map typography — 2026-12-05

Implemented local Android widget text size slider (85–115%, existing
default 100%) with preview and saved preference. RemoteViews applies
the scaling across compact, wide, forecast and clock layouts. Added
Arabic and English settings strings. Existing widget visual contract
tests and resource XML checks passed. Native compilation and launcher
fit at extreme fractions remain unverified.

Temperature map now samples the existing source-backed map grid at
selected and bundled city points. Labels use forecast units and zoom
dependent size/density with collision spacing. No per-city fetches.
A Chromium mobile-size test using a controlled grid response verified a
visible Muscat label, size growth from 12.3 to 12.95 px on zoom, and label
removal on switching to Rain & snow. TypeScript, the Android-config
web bundle build and 12 widget/design checks passed. No APK published.

### Separate Android QA package — 2026-12-05

Built the current local changes in an isolated Android staging copy as
Taqsi Test, application ID net.nabdhserv.myweather.qa, 1.0.0-qa / 96.
The QA app installs alongside the Play package and uses a test signing
certificate. Gradle assembleDebug, testDebugUnitTest and lintDebug passed
with Java 21, SDK 36 and build-tools 35.0.0. Verified APK signature,
package ID, archive integrity and authenticated-preview server copy.
No Play submission. Real launcher fit, touch behavior and performance
remain unmeasured.

### QA2 phone feedback — 2026-12-05

Reviewed both user recordings. The Rain & snow control was selected
around 6 s into the capture and the weather raster became visible
around 15 s, approximately nine seconds on that phone. This is a
single capture, not a fully instrumented latency or smoothness test.

Tide source lines now use non-interactive text for EOT20, OpenWaters,
and model-based timing. Widget uses launcher-reported SizeF variants
on Android 12+ (up to four), plus a conservative minimum-size layout
for legacy or missing size data. Short slots use smaller glyphs,
forecast rows depend on available height, and responsive backgrounds
have a bounded bitmap budget. Hardware validation on Honor/Xiaomi
remains open. TypeScript, 12 design/widget checks, assembleDebug,
testDebugUnitTest and lintDebug passed. QA-only 1.0.0-qa2/97,
net.nabdhserv.myweather.qa, same debug signer as QA1. APK SHA256
ea768c1977060eb411cebccb13dedc56fa5078a33a241fcc5d5d07d2e98c2bb8.

### QA3 widget fit follow-up — 2026-12-05

Reviewed new QA2 recordings. Rain/snow appeared approximately 5–6 s
after the basemap became visible and temporarily disappeared/reappeared
during zoom-out. Video is uninstrumented and only one phone/session.
QA3 does not change the map renderer or data requests.

Widget secondary text has stronger contrast on translucent backgrounds.
Tall compact widget variants center contents, and the wide forecast
variant groups the rows without stretching each row to fill the slot.
The main weather icon takes less space in tall widgets. Launcher size
negotiation and the user text-size setting remain in use.
Twelve widget/design checks, Gradle assembleDebug, testDebugUnitTest and
lintDebug passed. QA3 signed with the same QA key and validated as
net.nabdhserv.myweather.qa / 1.0.0-qa3 / 98. SHA256
0d533cb3ce098f863c7272a844a60393bb5b0eb0b670ca4d0952288a879e6aa3.
Hardware visual fit and compatibility outside the shown One UI still
require testing.

### QA4 independent widget text size — 2026-12-05

Font setting is per AppWidget ID, 85–120%. Existing global setting
is read as the fallback for instances without an override. Saving
the font slider rerenders only the selected widget. Per-ID settings
are cleaned on deletion and migrate on launcher restore.
Reduced vertical inner padding in taller layouts and gave forecast
rows more room. Launcher-owned gaps between slots are unchanged.
Widget font isolation unit test, 12 widget/design checks, Android
assembleDebug, testDebugUnitTest and lintDebug passed. QA4 build99
used the same QA package/signing key. APK SHA256
cb8e37558886d7b22318de9cb8f9fcd309315e32237584a476e9a5a05c209567.
Launcher visual verification remains open.

### QA5 widget spacing revision

QA4 screenshot showed remaining empty bands within the glass cards.
Weather 2x2 and 4x2 move the header and details toward the opposite
vertical edges, placing flexible space between content groups instead
of outside them. Deeper short weather slots use bounded text fitting;
the selected per-widget percentage still multiplies the base size.
No launcher grid spacing changes. Android assembly, units, lint
and 12 widget/design checks passed. Same QA ID and signing key,
version 1.0.0-qa5 / 100. Physical launcher fit remains unverified.

### QA6 compact widget typography and glyph

Compared the user's QA5 and production compact weather widgets.
QA6 increases the temperature baseline by 15% on roomy compact
slots (at least 140x56 dp) before applying the per-widget percentage.
City size follows the existing policy. Short slots use more of their
available width and height for weather glyphs. The legacy compact
layout's static glyph grows from 28 to 34 dp. Native assembly, unit
test and lint passed, plus 12 widget/design checks. Signed QA package
1.0.0-qa6 / 101. Visual comparison on the user's launcher remains open.

### Build 97 release candidate — 2026-12-05

Owner selected the accepted QA6 widget as the basis of the next production
update, after Google Play approves build 96. Prepared local production
identity net.nabdhserv.myweather, versionName 1.0.0, versionCode 97, target SDK
36. Includes the QA6 widget sizing/layout, zoom-aware temperature labels,
and in-app tide timing. The ready-tile pilot stays inactive in production.
Rain speed and continuity on real Android remain open verification items.

Local typecheck, targeted release tests, production WebView parity, Android
release assemble/bundle/unit tests/lint and merged manifest checks passed.
The broader npm suite passed 282/299; all 17 failures also occur against
pre-change HEAD 712c03cf6d08a011708bfd4795d7c652b6b9f326 in this checkout.
Unsigned AAB SHA256 6cbefb25c3c40c25a8661397d35368c74acc3a5189de1dc34f6c6f62e589c493.
The official local build 96 baseline passed its APK/AAB checksum checks.
CI upgrade audit now targets 96->97 and pins artifact 15757862588 (expires
2027-01-02 18:16 UTC). GitHub metadata accessible; this environment received
HTTP 403 from the artifact download redirect, so recheck in signed CI.
Pending: exact signed CI artifacts, emulator upgrade audit, physical Android
rain/widget checks, and Google Play approval of 96 before submitting 97.
Source changes remain local; nothing was uploaded to Google Play.

QA7 delivered for owner testing from the build 97 candidate, with byte-identical
bundled web assets and matching native Java sources. Taqsi Test uses
net.nabdhserv.myweather.qa, 1.0.0-qa7 / 102, signed with the QA6 certificate.
assembleDebug, testDebugUnitTest, lintDebug and APK signature/identity checks
passed. APK SHA256 c0b82c590f0890f7199d1f18c81e3f4b3198e1e7026050cd6a8857c72a46be73.
Drive ID 1Mxki43QrKOnMVyXpZeE5zEe4UqkaJ4K9. Physical-device approval pending.

QA7 live map spot check used the exact packaged WebView assets in desktop
Chromium (412×850 CSS pixels, touch emulation), around Muscat, with live
ECMWF rain/snow. Full initial coverage took 19.8 and 20.4 s after opening
diagnostics. Run 1 failed the zoom-in timestamp/coverage acceptance check
after 30 s (all tiles ready but displayed model time absent); pan and zoom-out
recovered. Run 2 passed settled coverage and valid time after zoom in, pan
and zoom out. The second run sampled 2/0/1 animation frames respectively
without a loaded model or transition canvas in the DOM. This is a DOM proxy
and does not establish pixel visibility or physical-device smoothness.
Widget source contracts (5) and the native font isolation unit test passed.
Physical phone testing and launcher acceptance on Honor, Xiaomi, Vivo, Oppo,
and OnePlus remain pending; no physical device access in this environment.

QA8 wind-only rendering revision, 2026-12-06. Draws fractional screen
coordinates and a continuously clipped 14–28 CSS px trail with a softer
gradient. Source vectors, map layers and particle setting budgets retained.
Typecheck and 55 focused tests passed. Chromium synthetic and live-data
checks observed fractional stroke heads before/after zoom; synthetic check
also exercised pan. Physical-device visual and performance checks pending.
QA8 .qa 1.0.0-qa8/103 assembled and unit-tested with the existing QA signer.
Drive APK 1IlaJlMLFFkuSgzmmWhvelRscGsv2Avdy, SHA256
8aa0688a216278a067fdddd2a3e6afe831c92735831588b692bdf89fbbce8c27.

QA9 rain/snow map finish, 2026-12-06. Changed only the opacity stops for
ECMWF cloud/rain/snow; RGB colours, the existing stops across
the palettes, thresholds, samples, request/render paths and transitions
were preserved. Palette slope maxima fell 22–29%; the isolated colour loop
showed no slowdown. Typecheck, 97 focused tests, Android debug/unit build
and matching test signing certificate passed. Live Chromium comparison
around Muscat at the same source hour, reversing the variant order: initial
coverage QA8 21.11/21.09 s and QA9 21.87/20.60 s. Both variants passed settled
coverage and valid time after zoom-in, touch-pan and zoom-out in both runs.
Transient DOM canvas gaps remain on zoom-out in both variants. Real Android
performance and perceived smoothness remain pending.
QA9 .qa version 1.0.0-qa9 / 104. Drive APK ID 1EpkGr53KfWXY_zM6uu3eYbjTDPEYnRnt,
SHA256 ff9caee7e38f763c26b9b312e53da9c91b4f913f199c1351988e10a706ec0574.

QA10, 2026-12-06. Weather-layer loading status changed from 0.75rem to
0.65rem. Arabic status measured 10.4 CSS px in the mobile Chromium viewport.
Typecheck, 50 interaction checks, Android assembly/unit tests and signature
verification passed. QA10 / 105 Drive ID 1mpnVTAIqcrEmUxynwF4rlQ08PLiQ6D3W,
SHA256 34d8fa75218e2c15a9f648c4cfd374548ad84e539de224aef606b711f9a3fe27.

QA11, 2026-12-06. Automatic ECMWF playback waits before consuming the
unrenderable portion of an hourly blend. It resumes at the held fraction
when both hours have certified coverage; exact endpoints and provider
cooldown remain reachable. Manual seek and fetch policy are unchanged.
Typecheck, 58 targeted timeline tests, Android debug build/unit tests and
signature verification passed. One live Chromium run near Muscat loaded
the first full frame in 20.6 s after diagnostics opened; after Play, the
slider first moved at 19.6 s, then reached 0.8 h at 22.6 s in 16 observed
positions. This validates progressive resume, not faster fetching or
physical-phone performance. QA11 / 106 APK Drive ID
1N4eVoMdFuy-V2tOYjmXDKC2hB4z50LcH, SHA256
cb5510077d4f7397c58b54d597a18f6ac12cb669796bc24fdb633e4f8632a0d5.

QA12, 2026-12-06. Prime one adjacent ECMWF hour per visible rain-map session
after the current hour has certified all three layers and remained settled
for at least 1.5 s. Idle priming disabled in Data Saver; no second idle
lookahead. Loading status is 0.625rem (10 CSS px verified in Arabic).
Typecheck, 59 targeted tests and Android build/signature checks passed.
Same-hour Chromium A/B near Muscat, waiting 12 s after full coverage before
Play: QA11 initial 20.58 s and first playhead motion 18.21 s after Play;
QA12 initial 21.32 s and first motion 8.60 s after Play. Only QA12 fetched
the next OM file during that controlled idle interval. Single A/B run,
physical-phone performance and subsequent-hour stalls remain open.
QA12 / 107 Drive ID 1kjN3J6PdQdGkSPUgYbFDWqCWByUiml1q, SHA256
c6ac23db996ee4c65f6d78ef6067910b8a0198a1f2c9fe7b0ed412995a5436a8.

20:03 phone video review, 2026-12-06: sampled forecast clock reaches 21:00
near clip second 6 and stays there until the zoom around second 27;
weather pixels remain visible before that gesture. A QA13 experiment
started speculative snow immediately and delayed competing fallback while
ECMWF was visible. In a same-hour Chromium two-hour playback comparison
near Muscat (4 s idle before Play), QA12 first motion 15.65 s, hour 1 at
20.02 s, 1.82 h at 38.61 s; experiment 17.35 s, 21.48 s, 1.81 h at
40.45 s. The test does not show improvement. Reverted experiment source
and staging version, kept QA12; QA13 APK was never uploaded. Fixed stale
source assertion to agree with QA12's tested idle-first scheduler.

Range/playback diagnosis and QA14, 2026-12-06. Same-hour live Chromium
trace at Muscat with QA12: three consecutive .om files each returned 12
256 KiB range responses across 18.0–18.5 s; cloud tile total p50 20.25 s,
rain 10.03 s, snow 4.65 s. The desktop run used the legacy raster path,
so it cannot isolate WASM or represent Android transport. 128 KiB/64-block
experiment increased initial full coverage from 20.49 to 33.88 s and was
not applied. QA14 adds next-frame per-layer timing and playback wait to
the existing opt-in clipboard report. A live copy during a 4.3-s wait
contained the 16Z displayed frame and 17Z pending frame with three layers.
Typecheck, 60 source tests, Android build/unit tests and signature passed.
QA14 / 109 APK Drive ID 1holEbAF0LvHFppQSy-mZL5QEQF24L5eP, SHA256
d1f2dc3cebeba56015e415c36df08f56946e8bc36301e4f6fdd9c41d680d5eb7.

QA15, 2026-12-06. Owner phone report reproduced a compact-playback
deadlock: scheduler base 10, playhead 16:59:55.230Z, certified frame 11
(17Z) drawn at 99.2%, no pending network frames. The fractional guard
required frame 12 before crossing to base 11, while compact scheduling
could only request frame 12 after crossing. Allow the transition onto
the ready base first, then guard the new blend until its successor is
certified. The exact trace regression fails with the old guard. Typecheck,
120 focused tests, Android debug/unit build and test certificate passed.
Live Chromium forced compact scheduling/worker renderer crossed the hour
and requested the third .om file; 18 worker tiles and zero raster
fallbacks. Real network delays still occurred (29 s longest hold in
that browser run); no new phone verification yet. QA15 / 110 Drive APK
1lUz_Ba9bNYCvoSu8L0ATAG7SpK_thEyx, SHA256
5af98bda344c43d8cb8d265687197294d36692c1d362d79ad12906bbb2b94f61.

QA16, 2026-12-06. At zoom 6 on Android's compact renderer, use 512px
physical tiles and align source bounds to that same grid. Zoom 7+ keeps
1024px physical tiles and the forecast sample policy is unchanged.
Same-hour Chromium A/B with forced compact worker renderer near Muscat:
first full coverage 29.98 -> 20.84 s; first movement after Play 26.89 ->
16.37 s; reach ~1.2 forecast hours 61.69 -> 40.32 s. Each of three .om
files used 19 -> 12 completed 256 KiB range requests, ~37% fewer bytes.
Raster fallback zero in both. Separate zoom-in/touch-pan/zoom-out test
recovered full coverage, with transient canvas gaps during zoom. 85
targeted unit and 60 source tests, Android assembly/unit and signature
passed. Physical-distribution performance remains unverified. QA16 / 111
Drive ID 1UjbssSPPMsmSDD0Wx3NAcJlm40DW_vv8, SHA256
ec710825d62055b148622566f36ba60281ee13a7caf6f2c60da76a8e52e5ad8b.

QA17, 2026-12-07. Reuse the full geographic footprint of already
certified viewport tiles for the zoom snapshot, with the existing
pixel budget, time anchor, overlap requirement and timeout. Cold
coverage in paired compact Chromium runs near Muscat at the same hour
was 21.64 s QA17 vs 22.31 s control. Both passed zoom-in/pan/zoom-out
settled coverage. During the sampled zoom-out, control had 68/83
samples without a loaded weather canvas or hold image, candidate had
0/85; the candidate held a snapshot in 66 samples. This is a DOM
sample, without extrapolation to visible pixel coverage or real-device
performance, and requires a single dominant certified frame.
Typecheck, 113 focused checks, Android build/unit and signature passed.
QA17 / 112 Drive ID 1boMbK45AHMMnofvXu1hdvgeXDO-Zp4cq, SHA256
0572b2f9d2dfe659736e08da36cabb95dd79e8a1ea6e750a01db282e01168b5a.

Ready-tile loopback trial, 2026-12-07. Shared the exact QA17 ECMWF RGBA
palettes between the on-device renderer and off-device producer, and
updated the interpolation parity tests to exercise those palettes.
Typecheck and 33 gateway/cache/raster/client checks passed.

Pinned ECMWF 00Z run, 08/09/10Z valid hours, 412×850 Chromium at zoom 3
around Muscat: prepared 135 validated PNGs (6,267,196 bytes). Per-hour
preparation 51.2, 49.5 and 54.6 s on isolated loopback service; a batch
retrieval of all 135 from cache took 564 ms (client p95 520 ms).
Warm pilot vs QA17 compact browser on-device path: first visual 0.53
vs 35.62 s; two forecast hours 8.39 vs 80.04 s; longest sampled
playhead hold 0.30 vs 36.64 s. Pilot transferred the expected 135
PNG paths. Both used the same live model run and test viewport.
Separate exact programmatic zoom 6 to 3 after both views were warmed
completed in 0.52 s, including 15/17 DOM samples without a loaded
weather node. The first estimated zoom-6 warm window missed 13 PNGs
which the pilot generated before the successful measurement. Any real
deployment needs proven viewport warm bounds and coverage-aware
activation, plus hosted/network and physical-phone acceptance.
Nothing deployed or enabled by default. QA17 remains phone reference.

HTTPS phone-pilot preparation, 2026-12-07. Added an opt-in external
cache-only listener (TILE_PUBLIC_PORT), keeping /__render/, diagnostics
and cold rendering on loopback. Added a project-context Dockerfile and
a Muscat prewarm command. Cache-only misses trigger client fallback
even when a previous PNG frame was still visible. Typecheck and 34
focused tests passed. Actual verified loopback TLS test returned a
byte-identical ECMWF PNG and 404 for the renderer and a cold tile,
with no rendering of that cold request. The widened 512x1024 viewport
prepared 90 verified PNGs per hour for three hours at zooms 3/6.
Chromium over local HTTPS showed 0.60 s initial coverage and 8.49 s
of wall time to advance two forecast hours. An injected next-hour HTTP
404 successfully switched to the on-device ECMWF canvas. Hosted HTTPS
and device verification pending. No Railway resources were changed.

Hosted ready-tile QA18, 2026-12-07. Separate Railway service
taqsi-ready-tiles-qa (18adadd9-4af5-45d5-9f14-8e9a8d6b861f)
in existing MyWeather Global City Search project. Pinned deploy
4f464e61-dedf-4c00-9b39-fe22b7b9c2a4, SUCCESS, from isolated branch
qa-ready-tiles-dec07 at 2fbd3f019ff2ea5c274767c244bf12f5a60ad25b.
Domain https://taqsi-ready-tiles-qa-production.up.railway.app serves
cache only. 1 vCPU / 1 GB cap, 64 MiB cache, 15 min rewarm. No other
services or main branch changed. Real run 20261207T0600Z prepared 270
PNGs for 12/13/14Z at zoom 3/6; manifest 200, six tested PNGs had real
256px images, internal routes and uncached tile returned 404. Browser
with QA18 opt-in UI: zoom 3 first complete visible layers 301 ms,
two forecast hours 9.91 s, longest measured playhead hold 1.07 s.
Typecheck, 60 source checks, Android debug unit tests and signing passed.
QA18 / 113 APK 1ABoiCPp73zyZ19hntb7gTbLRyVATxHg4 SHA256
508d2fc60ae2c15a9f648c4cfd374548ad84e539de224aef606b711f9a3acbc929c2ed8062c00eeb25.
Pilot defaults off and has a compare toggle in map diagnostics only
in builds with a configured QA origin. Actual phone comparison pending.

QA19 / 114 (2026-12-07): Legacy on-device ECMWF playback no longer
stops solely because the camera is moving or settling. During gestures
the candidate forecast hour(s) must cover the live viewport in all
three layers, including the active zoom and reveal gates. A single-hour
zoom snapshot can protect the display while the clock waits for replacement.
The ECMWF fetch scheduler and hosted pilot are unaffected.
Typecheck, 34 spatial policy tests and 12 targeted playback assertions
at zoom 3/6 passed. Chromium mobile emulation with live ECMWF completed
zoom-in, pan and zoom-out with matching source times, complete coverage
and a weather node in every sampled frame. Physical Android gesture and
playback timing remain to be measured. The supplied recording exceeded
the attachment transfer limit.

QA20 / 115, 2026-12-07. Compact spatial playback can start the second
lookahead once the current blend reaches 25% and both bracketing hours
are ready. A request already started survives a fraction change. The
scheduler still limits decoding to one incomplete hour and prioritizes
viewport coverage during gestures. 34 spatial tests, typecheck, Android
debug tests, and QA19-equivalent signing passed. Live mobile Chromium
advanced 1.84 forecast hours in 38.26 s with an 18.08 s initial playback
wait; cold/warm timings vary and the phone improvement is unverified.
QA APK Drive ID 1wfikoF1x98KtOBfrSb3p06g7PZi2gi8f
SHA256 847dc7b68fab7e49195340800e3e88742e5995b4bcb8a71330408179c04499df.
Sequential QA19 Chromium comparison reached the same 1.84 hours in
37.85 s, with a 17.86 s initial wait. This run does not demonstrate a
speedup for QA20.

QA21 / 116, 2026-12-11. Android widget settings now group layout and
font, appearance, and city, with a live clock preview and bilingual
12/24-hour controls. Clock format overrides use widget IDs, migrate on
launcher restore and are removed on deletion. Legacy format is 24 hours.
Wide clock columns are vertically centered inside the card.
QA20 web assets reused. Android build/unit tests, XML checks and matching
QA20 signature passed. Launcher/device rendering remains unverified.
Drive ID 1cKrpuu-niyLcBLk42-2K87u7hRZxzU8x
SHA256 a477bf1ef83700060b72e50fe2fd206368f464db9daa2678cafad695e4fc0e86.

QA22 / 117, 2026-12-11. Native widget settings adopt Taqsi navy and
glass surfaces, Material-style touch feedback, application RTL from the
weather payload and system-bar insets. The live preview shares the
launcher RemoteViews renderer and uses the same weather and appearance
bindings. Adaptive glass uses the Android 12+ system accent and ocean
fallback on earlier versions. Android debug build/unit tests, resource
checks and matching QA21 signature passed. Physical launcher/visual
checks remain pending. QA21 web assets reused.
Drive ID 1mVQc0IU9VwPU81jG3Je9ihw9nc6owDy0
SHA256 b8c1865b4df74f63191e3f4522c4b3b785caf266bbb682400dfcf4aee7731823.

QA23 / 118, 2026-12-11. Phone video confirms QA22 exits when entering
widget settings, before the preview is drawn. No exception trace is
available. Settings now inflates the shared wide card as local views
and binds preview state directly. Launcher RemoteViews stay in the
provider. Six widget contract checks, Android build/unit tests and
matching QA22 signature passed. The original phone still needs retest.
Drive ID 1rei17vNeYxc6Rt6RnkzfGs9oDY9zSpD5
SHA256 ff34137769b114fe545c61f310e7e2a9cffbe77e4e77b0135e693030c9fca610.

QA24 / 119, 2026-12-13. Successful app forecast updates now republish
the widget payload for saved cities and the current-location point.
Foreground scheduled refresh includes the widget's selected location
when it differs from the active city, under the app's existing interval
and Wi-Fi settings. Identical widget payloads are skipped.
Typecheck and six widget contract checks passed. Chromium with simulated
forecasts and a mock Android bridge covered saved-city and GPS refresh:
widgets advanced from 18° to 22° while the active city stayed at 30°.
Physical launcher verification remains pending.
Android build/unit tests and matching QA23 signature passed.
Drive ID 11yZRmbr0kLXQ3TpCCV0Xe5rf6UeYHNoz
SHA256 f5f5f28f1ddc3a39bac676a8ec76d63761fba889eced92ba624a48e4c2b67892.

## Build 100 candidate
Build 99 (1.0.0) was accepted as an Alpha draft after signed CI run 50325073947.
The next candidate preserves versionName 1.0.0 and adds an optional forecast
widget with compact, horizontal, and detailed layouts. Signed device evidence
and Play Console acceptance for build 100 are pending.

## Build 101 candidate
Build 101 (1.0.0) is based on main commit 1062f7f, carrying the status-bar
contrast fixes, locked npm updates and CI changes from PR 138. It adds a
home-screen comparison between the selected city's forecast daily maximum
and the archived maximum for the same calendar date one year earlier.
The CI upgrade audit uses the signed Build 100 candidate artifact as baseline.

### Temperature comparison card copy and dismissal
The Home card uses simpler comparison copy, removes the visible provider
label, and offers an accessible close button at the physical top left in
Arabic and English. Dismissal persists in weather preferences, with a switch
under Settings > Appearance to restore the card. The temperature update line
automatically hides five seconds after display. The comparison still uses
daily highs and skips the archive request while the card is disabled.
This follow-up is separate from the previously signed Build 101 package.

### Today’s outlook and widget reading on resume
Home summarizes the remaining local day from the selected city's real forecast:
the next precipitating hour, a strong gust, or the daily conditions and high.
The existing widget bridge still publishes the refreshed forecast snapshot;
Home also rereads the native temperature snapshot on visibility/focus changes
and keeps the existing location and freshness comparisons. Launcher/device
verification belongs to the next Android build.
Chromium with controlled forecasts and an Android bridge mock verified the
summary, pull-to-refresh publication, and resume-time temperature and timestamp.

Today’s outlook can be dismissed for its current city, date, and summary.
A changed outlook becomes visible again. Live Open-Meteo forecasts and archive
responses verified the cards while switching Muscat → London → Muscat in
Chromium. A controlled forecast change verified that the dismissed card
reappears. No Android package was built.

Daily outlook dismissals now persist per city. The card returns when the
summary changes or the city's local date advances. The archived high caption
is centered and uses the same gold accent as the hourly weather icons.

### Forecast widget and location follow-up
The forecast strip places current conditions at the reading edge and separates
them from the forecast days. The day columns use a compact date badge and a
forecast-specific sunny glyph. The GPS flow publishes coordinates before
reverse geocoding and refreshes an active GPS preview when the app resumes.
The Home temperature timestamp is shown for five seconds per city view.
Type check, widget/Home source contracts, XML parsing and a simulated distant
cached fix were checked. Android launcher rendering is pending a device build.
The weather alerts currently render inside Home; Android system notifications
are not implemented.

### Widget glass appearance
Added Midnight Blue and Aurora, persistent horizontal/vertical gradient
controls, and rounded, soft-corner, and capsule profiles. The widget and its
settings preview share the renderer. Automatic direction preserves legacy
palettes and places Midnight Blue vertically. Widget source contracts and
Arabic/English XML resources passed checks. Android rendering remains
unverified on a launcher. The supplied Glassify archive was unavailable in
the workspace, so the reference screenshot guided the appearance.

### Widget size previews and apply
Widget settings render the launcher layouts for compact, wide and detailed
sizes through the shared surface renderer. Size selection is preview-only.
Appearance changes are staged until Apply; Back discards the draft. The
launcher no longer prints the temperature update time next to the city.
Temperature timestamps remain in the shared snapshot for freshness ordering.
Test packaging uses the existing separate Test application ID.

### GPS locality names
GPS previews have a separate identity from saved cities, including at the
same coordinates. Reverse lookup asks for more local detail, prefers
neighborhood/village results over early city-level responses, and only
caches broad fallback names for five minutes. Forecast loading remains
independent of reverse lookup. Build 111 predates this change.

For a public coordinate in Al Seeb, the live reverse lookup returned
Al Maabilah South and a numbered block. The named suburb now takes priority.
The Build 112 web assets passed a Chromium geolocation test: tapping My
Location showed Al Maabilah South, requested its coordinates, and retained
the name across reload. Geolocation was simulated; the address response was live.

The GPS header now includes the local name and nearest city/wilayat. Android
reverse lookup uses the existing bounded native HTTP transport with a WebView
fallback. The primary OSM local name wins over secondary locality and
numbered blocks. With simulated GPS and live reverse responses, the web
interface showed حي العرفان, شعبية الخوض and الموالح الجنوبية, each under
ولاية السيب, and kept those labels through reload. Device testing is pending.

### Independent launcher widgets
The widget dashboard can pin a compact, wide or detailed draft through Android.
The success callback stores only the new widget's appearance under its widget ID.
Existing widgets keep legacy settings until individually configured; changing
dashboard defaults first snapshots them. Steppers adjust all four sliders and
forecast/main glyphs are slightly larger. The background temperature cache is
city-specific so independent widgets do not overwrite each other's readings.
Launcher confirmation and actual allocated dimensions need device verification.

### Stable 1.0.0 / build 114 source integration
Merged the feature source used by Taqsi Test 114 (da55dd1) into the current
main history. The stable source uses net.nabdhserv.myweather, with the existing
release signing configuration and versionName 1.0.0. CI expectations, signed
artifact names, and bilingual release notes are aligned with versionCode 114.
Build and signing were deferred at the owner's request. The Test APK is a
separate package and is not a Play release artifact. The signed upgrade and
widget device checks remain pending for the stable artifact.

### Widget studio (development candidate)
New shared RemoteViews studio layouts, pinned preview, design gallery,
separate ring and dual-city tools, and widget-to-city Home navigation are
staged on feature/widget-studio from stable 114. See
docs/WIDGET-STUDIO-ACCEPTANCE.md for the requirement-by-requirement status.
Full acceptance and integration into main remain pending.

## Test 138 source integration

Test 138's widget, calendar and map changes are integrated into main source
under the existing production identity. The separate signed QA build and
Android verification are archived on private QA main. See
[weather map roadmap](docs/WEATHER-MAP-ROADMAP.md) for results and product scope.

## Test 144 source preservation

Integrated the archived Test 144 application changes into the 114 line
that already had the Test 138 checkpoint. The production build identity
is 114. The owner confirmed the published Google Play build is 100.
The separate Test 145 candidate uses the integrated source and existing
Test signing identity. See [weather build ledger](docs/WEATHER-TEST-BUILDS.md)
for the Android measurements and remaining playback regressions.
