import assert from "node:assert/strict";
import test from "node:test";
import { readBestPosition } from "./geo.ts";

test("a precise fix within the grace window replaces the coarse fix before publication", async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator")!;
  const pending: PositionCallback[] = [];
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { geolocation: { getCurrentPosition: (resolve: PositionCallback) => pending.push(resolve) } },
  });
  t.after(() => Object.defineProperty(globalThis, "navigator", original));
  const observed: number[] = [];
  const work = readBestPosition((fix) => observed.push(fix.lat), 1500);
  await Promise.resolve();
  const position = (latitude: number, accuracy: number, timestamp: number) =>
    ({ coords: { latitude, longitude: 141, accuracy }, timestamp }) as GeolocationPosition;
  pending[0]!(position(43.04, 1500, 1));
  await Promise.resolve();
  pending[1]!(position(43.06, 15, 2));
  assert.equal((await work)?.lat, 43.06);
  assert.deepEqual(observed, [43.06]);
});
