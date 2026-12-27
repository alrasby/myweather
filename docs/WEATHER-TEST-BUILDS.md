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
| 141 | Candidate checkpoint. Warm one next-hour source dataset before the current raster finishes while preserving normal frame promotion. Compare against exact 138 on Android 15 before conditional delivery or app integration. |

This record precedes candidate source integration. Keep model sources and
the production identity intact. Do not promote Test-only findings as
verified distribution behavior.
