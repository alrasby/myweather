/** Warm three consecutive forecast hours covering a phone view near Muscat.
 * This command only calls the renderer's loopback listener. */
import { validTile, tilePath } from "./contracts.mjs";
import { validPng } from "./pngIntegrity.mjs";

const port = Number(process.env.TILE_PORT ?? 8788);
const origin = new URL("http://127.0.0.1");
origin.port = String(port);

async function get(path, timeout) {
  const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error(`Pilot request failed (${response.status}): ${path}`);
  return response;
}

function viewportTiles(zoom) {
  // A centered 512×1024 CSS-pixel view leaves margin around a 412×850 phone.
  const world = 256 * 2 ** zoom;
  const x = (58.3829 + 180) / 360 * world;
  const y = (1 - Math.asinh(Math.tan(23.588 * Math.PI / 180)) / Math.PI) / 2 * world;
  const cells = [];
  for (let row = Math.floor((y - 512) / 256); row <= Math.floor((y + 512) / 256); row++) {
    for (let col = Math.floor((x - 256) / 256); col <= Math.floor((x + 256) / 256); col++) {
      cells.push({ z: zoom, x: col, y: row });
    }
  }
  return cells;
}

const manifest = await (await get("/v1/manifest.json", 20_000)).json();
if (process.env.TILE_PILOT_RUN_ID && process.env.TILE_PILOT_RUN_ID !== manifest.runId) {
  throw new Error("The upstream run changed before the pilot warm pass");
}
const start = process.env.TILE_PILOT_START_UTC === undefined
  ? Date.now()
  : Date.parse(process.env.TILE_PILOT_START_UTC);
const first = manifest.validTimes.findLastIndex(time => Date.parse(time) <= start);
const hours = manifest.validTimes.slice(first, first + 3);
if (first < 0 || hours.length !== 3 ||
    hours.some((time, index) => index > 0 && Date.parse(time) - Date.parse(hours[index - 1]) !== 3_600_000)) {
  throw new Error("The pilot requires three consecutive available ECMWF hours");
}
const zooms = (process.env.TILE_PILOT_ZOOMS ?? "3,4,5,6").split(",").map(Number);
if (zooms.some(zoom => !Number.isInteger(zoom) || zoom < 3 || zoom > 6)) {
  throw new Error("Invalid pilot warm zoom");
}
const tiles = [...new Set(zooms)].flatMap(viewportTiles);
for (const [offset, validTime] of hours.entries()) {
  const began = performance.now();
  let bytes = 0;
  for (const layer of manifest.layers) {
    for (const cell of tiles) {
      const request = { ...cell, runId: manifest.runId, timeIndex: first + offset, layer };
      if (!validTile(manifest, request)) throw new Error("Pilot viewport contains an invalid tile");
      const path = tilePath(manifest, request);
      const bytesOfTile = Buffer.from(await (await get("/v1/tiles/" + path, 65_000)).arrayBuffer());
      if (!validPng(bytesOfTile)) throw new Error("Invalid PNG: " + path);
      bytes += bytesOfTile.length;
    }
  }
  console.log(JSON.stringify({ runId: manifest.runId, validTime, tiles: tiles.length * manifest.layers.length,
    bytes, elapsedMs: Math.round(performance.now() - began) }));
}
