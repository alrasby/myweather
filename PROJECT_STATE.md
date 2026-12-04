# Project state — 2026-12-04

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

Active owner-approved implementation (Dec4): map rendering/data quality plus
non-assistant AI; assistant/chat/daily generated summary explicitly deferred.
Branch feature/map-engine-intelligence (not yet merged/released): regional-first
real forecast grids, TTL/abort/retry safeguards, wind-only bilinear sampler,
static frame suspension, bounded on-device render-quality learning, perceptual
wind/temp colours and longer bounded wind trails. Rain/snow/cloud colours and
source-backed precipitation contracts retained. On-demand numeric ECMWF AIFS/IFS
comparison at the same selected UTC hour and rule-based activity-hour ranking.
No generative provider/key/paid plan, no assistant UI, no invented rain/confidence.

Local evidence so far: typecheck + Android WebView build passed; actual wind
samplers matched2500 cases, Node median137.08ms->11.605ms (11.81x, not Android FPS).
Grid TTL/aborted-flight/cooldown/no recursive403 tests4/4 passed. CI-equivalent
unit groups passed (plus3 dependency-security checks after a clean locked
install fixed the workspace dependency symlink path).
Browser + exact signed native APK validation and release gates
remain pending; candidate is1.0.0/build97. Build96 remains the last verified release; audit blockers above
remain open. Next: finish browser integration, publish reviewable branch/PR,
CI + signed97 upgrade validation before claiming release acceptance.
