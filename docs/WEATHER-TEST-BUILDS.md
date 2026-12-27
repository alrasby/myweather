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
| 142 | Candidate on the 138 playback path. Prepare the next complete cloud, rain and snow raster only after visible coverage is certified. Conditional Android 15 delivery gate in progress. |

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
