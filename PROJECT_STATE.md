# Project state — 2026-12-03

Baseline main e42ae439252ec2b7334707a9d9b7a0871f9162d1 (application build94).
Audit branch audit/security-release95; target version1.0.0/build95.

Confirmed fixes: bound pre-HTTP geocoder worker connections/socket inactivity,
request-target/query-field size and denied-client rate-limit table growth;
stop periodic weather polling when hidden and prevent overlap; dispose native
JS interfaces/insets listener; unexport widget broadcast receiver; add in-app
privacy link. Update vulnerable build dependencies (cross-spawn/glob, tar8 override).
No forecast, GPS, lunar, map renderer, icon or storage-schema changes.

Local evidence: typecheck PASS; release QA59 PASS; focused source/security tests14
PASS; foreground-refresh2 PASS; GeoNames service11 PASS; npm audit all+production
0 advisories after fixes; Capacitor Android web build/sync PASS with tar8; bundle
integrity PASS. Full PR Android/native IME CI and exact signed APK emulator test
are pending. No Android SDK/KVM locally; production signing stays in Actions.

Added release candidate gate: merged APK manifest permissions/flags, baseline94
artifact digest, signed95 install/update + Fahrenheit preference persistence,
lifecycle/offline/permission smoke and emulator meminfo/cpu/batterystats evidence.
This is NOT physical-device endurance/battery measurement or heap leak proof.
Acceptance remains INCOMPLETE until essential gates pass; disclose untested
physical devices, Play app-signing key update compatibility and live server
rollout separately. Server source changes are not yet deployed to Railway.
Next: full PR CI, diagnose any failures, merge verified source, build signed95,
inspect exact-release emulator results and deliver APK/AAB with audit report.


## Follow-up: deployed EOT20 integration / build96
- Baseline d449104: signed build95 install/update/lifecycle/offline/permissions
  emulator gate and main Android CI passed (runs47149054555/47149054701).
- Owner enabled the independent tide service in a different Railway project.
  HTTPS myweather-production.up.railway.app health200 and real48h Muscat
  forecast200,577 samples,8 extrema; exact app parser accepts it. CORS
  http://localhost verified. It is astronomical atlas-MSL, not calibrated gauge
  or navigation data; existing shipped candidate95 used Marine hourly sea level.
- Build96 enables only the verified CC-BY EOT20 gateway, retains fallback,
  raises transport deadline6->15s after measured7.5–8.2s requests, caches max16
  validated forecasts for45min, aborts on screen disposal. No other weather,
  map/GPS/storage/signing/identity change. Version code96 preserves version1.0.0.
- Add exact-release emulator assertion for visible live EOT20 label. Full CI,
  final signing/install/update and measurements pending for this revision.
- Separate city geocoder service security rollout remains failed; actual build
  logs unavailable through connector. Do not confuse it with working tide
  service. Physical battery/endurance and heapdump leak proof remain untested.
