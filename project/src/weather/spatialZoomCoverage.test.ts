import assert from "node:assert/strict";
import {test} from "node:test";
import {retainedTileWorldXs,retainedWorldCoverage,spatialZoomCaptureBounds,spatialZoomNeedsNewCoverage} from "./spatialZoomCoverage.ts";

test("a different Leaflet zoom requires newly delivered coherent tiles",()=>{
 assert.equal(spatialZoomNeedsNewCoverage(7,6),true);
 assert.equal(spatialZoomNeedsNewCoverage(6,3),true);
 assert.equal(spatialZoomNeedsNewCoverage(4,8),true);
 assert.equal(spatialZoomNeedsNewCoverage(3,3),false);
});
test("a small pan is not a zoom and must retain previously painted weather",()=>{
 assert.equal(spatialZoomNeedsNewCoverage(5,5.001),false);
 assert.equal(spatialZoomNeedsNewCoverage(null,5),false);
 assert.equal(spatialZoomNeedsNewCoverage(NaN,5),false);
 assert.equal(spatialZoomNeedsNewCoverage(5,Infinity),false);
});

test("zoom hold uses the existing full tile footprint, including wrapped longitudes", () => {
  const bounds = spatialZoomCaptureBounds(
    { x: -43, y: 400 }, { x: 369, y: 1250 }, { x: 512, y: 512 }, 6);
  assert.deepEqual(bounds, { left: -512, top: 0, right: 512, bottom: 1536 });
});

test("zoom capture clips at the poles and respects exact tile boundaries", () => {
  const bounds = spatialZoomCaptureBounds(
    { x: 512, y: -30 }, { x: 1024, y: 2100 }, { x: 512, y: 512 }, 3);
  assert.deepEqual(bounds, { left: 512, top: 0, right: 1024, bottom: 2048 });
  assert.equal(spatialZoomCaptureBounds(
    { x: 0, y: -600 }, { x: 300, y: -520 }, { x: 512, y: 512 }, 3), null);
});

test("retained weather crosses the dateline without counting uncovered pixels", () => {
  const last = { left: 980, right: 1070, top: 60, bottom: 170 };
  assert.deepEqual(retainedWorldCoverage({ left: -20, right: 20, top: 80, bottom: 160 }, last, 1024),
    { shift: -1, overlaps: true, complete: true });
  assert.deepEqual(retainedWorldCoverage({ left: -20, right: 60, top: 80, bottom: 160 }, last, 1024),
    { shift: -1, overlaps: true, complete: false });
});

test("retained tiles follow adjacent world copies without filling uncertified geography", () => {
  assert.deepEqual(retainedTileWorldXs(0, 512, 4096, 3584, 4608), [4096]);
  assert.deepEqual(retainedTileWorldXs(3584, 512, 4096, -512, 512), [-512]);
  assert.deepEqual(retainedTileWorldXs(512, 512, 4096, 3584, 4608), []);
  assert.deepEqual(retainedTileWorldXs(0, 512, 4096, -512, 5120), [0, 4096]);
});
