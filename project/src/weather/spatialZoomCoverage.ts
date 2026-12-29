/** A completed ECMWF tile set is valid only for its actual Leaflet zoom.
 * After pinch/zoom the old tiles are rendered at a different grid zoom and
 * can no longer authorize a "complete source" or be blended with the new
 * requested hour. Keep it until the gesture settles, then invalidate once.
 */
export function spatialZoomNeedsNewCoverage(
  completedZoom: number | null, currentZoom: number,
): boolean {
  return completedZoom !== null && Number.isFinite(completedZoom) &&
    Number.isFinite(currentZoom) && Math.abs(completedZoom - currentZoom) > 0.01;
}

/** Expand a complete viewport to the edges of its certified tiles. The
 * coverage check already required every tile intersecting the viewport. */
export function spatialZoomCaptureBounds(
  min: { x: number; y: number }, max: { x: number; y: number },
  tile: { x: number; y: number }, zoom: number,
) {
  if (![min.x, min.y, max.x, max.y, tile.x, tile.y, zoom].every(Number.isFinite) ||
      tile.x <= 0 || tile.y <= 0 || max.x <= min.x || max.y <= min.y) return null;
  const left = Math.floor(min.x / tile.x) * tile.x;
  const right = Math.ceil(max.x / tile.x) * tile.x;
  const top = Math.max(0, Math.floor(min.y / tile.y) * tile.y);
  const bottom = Math.min(256 * 2 ** zoom, Math.ceil(max.y / tile.y) * tile.y);
  return bottom > top ? { left, top, right, bottom } : null;
}

type PixelRect = { left: number; top: number; right: number; bottom: number };
export type RetainedTileFootprint = ReadonlyArray<PixelRect>;

/** Select the world copy with the most certified weather pixels in view. */
export function retainedWorldCoverage(
  view: PixelRect, raster: PixelRect, worldWidth: number, tiles?: RetainedTileFootprint,
) {
  const nearest = Math.round((view.left + view.right - raster.left - raster.right) / (2 * worldWidth));
  const width = raster.right - raster.left;
  const height = raster.bottom - raster.top;
  const rectangles = tiles ?? [{ left: 0, top: 0, right: 1, bottom: 1 }];
  let shift = nearest;
  let area = 0;
  for (const candidate of [nearest, nearest - 1, nearest + 1]) {
    const left = raster.left + candidate * worldWidth;
    let covered = 0;
    for (const tile of rectangles) {
      const w = Math.max(0, Math.min(view.right, left + tile.right * width) -
        Math.max(view.left, left + tile.left * width));
      const h = Math.max(0, Math.min(view.bottom, raster.top + tile.bottom * height) -
        Math.max(view.top, raster.top + tile.top * height));
      covered += w * h;
    }
    if (covered > area || (covered > 0 && covered === area && candidate === 0)) {
      shift = candidate;
      area = covered;
    }
  }
  return { shift, overlaps: area > 0, complete: area > 0 &&
    area >= (view.right - view.left) * (view.bottom - view.top) - 1e-6 };
}

/** A delivered Mercator tile can fill any visible copy of the same world. */
export function retainedTileWorldXs(
  x: number, tileWidth: number, worldWidth: number, left: number, right: number,
): number[] {
  if (![x, tileWidth, worldWidth, left, right].every(Number.isFinite) ||
      tileWidth <= 0 || worldWidth < tileWidth || right <= left) return [];
  const first = Math.floor((left - x - tileWidth) / worldWidth) + 1;
  const last = Math.ceil((right - x) / worldWidth) - 1;
  return Array.from({ length: Math.max(0, last - first + 1) },
    (_, index) => x + (first + index) * worldWidth);
}
