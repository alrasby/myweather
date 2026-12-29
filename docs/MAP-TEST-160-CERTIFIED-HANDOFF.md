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
